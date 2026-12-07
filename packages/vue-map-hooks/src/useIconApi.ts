import * as Cesium from 'cesium';
import { onScopeDispose, shallowRef, type Ref, watch } from 'vue';

// ============ Type Definitions ============

// 弹窗默认模板仅显示文本；转义 HTML 特殊字符，避免接口内容被浏览器解析为标签。
const escapeHtml = (value: unknown) =>
  String(value).replace(
    /[&<>"']/g,
    (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        char
      ]!,
  );
export interface IconItem {
  id: string | number;
  lon: number;
  lat: number;
  height?: number;
  riskLevel: number;
  label?: string;
  time?: string;
  info: {
    content?: Array<{ type: string; content: string }>;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export interface RiskLevelIcon {
  level: number;
  icon: string;
}

export interface IconHoverInfo {
  item: IconItem;
  screenX: number;
  screenY: number;
}

export interface IconPrimitiveOptions {
  viewer: Cesium.Viewer;
  riskLevels?: RiskLevelIcon[];
  minPixelDistance?: number;
  flash?: boolean;
  popup?: boolean;
  popupRender?: (item: IconItem) => string;
  onHover?: (info: IconHoverInfo | null) => void;
}

export interface UseIconApiProps {
  /** 场景实例由调用方提供，允许不同地图独立使用。 */
  viewer: Cesium.Viewer;
  data: Ref<IconItem[]>;
  riskLevels?: RiskLevelIcon[];
  minPixelDistance?: number;
  flash?: Ref<boolean>;
  popup?: boolean;
  popupRender?: (item: IconItem) => string;
  onHover?: (info: IconHoverInfo | null) => void;
}

// ============ Internal ============

interface InternalItem {
  data: IconItem;
  billboard: Cesium.Billboard;
  cartesian: Cesium.Cartesian3;
}

const DEFAULT_RISK_LEVELS: RiskLevelIcon[] = [];

// ============ useIconApi Composable ============

export function useIconApi(params: UseIconApiProps) {
  const {
    data,
    riskLevels,
    minPixelDistance,
    flash,
    popup,
    popupRender,
    onHover,
  } = params;
  const iconLayer = shallowRef<IconPrimitive | null>(null);
  const dispose = () => {
    iconLayer.value?.destroy();
    iconLayer.value = null;
  };
  watch(
    data,
    (value) => {
      iconLayer.value ??= new IconPrimitive({
        viewer: params.viewer,
        riskLevels: riskLevels ?? DEFAULT_RISK_LEVELS,
        minPixelDistance: minPixelDistance ?? 20,
        flash: flash?.value ?? false,
        popup: popup ?? true,
        popupRender,
        onHover,
      });
      iconLayer.value.setData(value ?? []);
    },
    { immediate: true },
  );
  if (flash) watch(flash, (value) => iconLayer.value?.setFlash(value));
  onScopeDispose(dispose);
  return { iconLayer, dispose };
}

// ============ IconPrimitive Class ============

export class IconPrimitive {
  id: string;
  private _billboardCollection: Cesium.BillboardCollection;
  private _viewer: Cesium.Viewer;
  private _items: Map<string | number, InternalItem> = new Map();
  private _riskLevelIcons: Map<number, string>;
  private _minPixelDistance: number;
  private _flash: boolean;
  private _flashScale: number = 1.0;
  private _flashStartTime: number = 0;
  private _lastThrottleTime: number = 0;
  private _destroyed = false;
  private _handler: Cesium.ScreenSpaceEventHandler | null = null;
  private _onHover: (info: IconHoverInfo | null) => void;
  private _popup: boolean;
  private _popupRender: (item: IconItem) => string;
  private _popupEl: HTMLDivElement | null = null;

  constructor(options: IconPrimitiveOptions) {
    this.id = Cesium.createGuid();
    this._viewer = options.viewer;
    this._billboardCollection = new Cesium.BillboardCollection({
      scene: options.viewer.scene,
    });
    this._riskLevelIcons = new Map(
      (options.riskLevels ?? DEFAULT_RISK_LEVELS).map((r) => [r.level, r.icon]),
    );
    this._minPixelDistance = options.minPixelDistance ?? 20;
    this._flash = options.flash ?? false;
    this._onHover = options.onHover ?? (() => {});
    this._popup = options.popup ?? false;
    this._popupRender =
      options.popupRender ??
      ((item: IconItem) => {
        const lines = [
          `<div style="margin-bottom:4px;font-weight:600;color:#fff;">${escapeHtml(item.id)}</div>`,
        ];
        // if (item.lon != null)
        //   lines.push(`<div>经度: ${item.lon.toFixed(6)}</div>`);
        // if (item.lat != null)
        //   lines.push(`<div>纬度: ${item.lat.toFixed(6)}</div>`);
        // if (item.height != null) lines.push(`<div>高度: ${item.height}m</div>`);
        // lines.push(`<div>风险等级: ${item.riskLevel}</div>`);
        // if (item.time) {
        //   lines.push(`<div>${item.time}</div>`);
        // }
        if (item.info.content) {
          item.info.content.forEach((subItem) => {
            lines.push(
              `<span style="background:#80808042;white-space:normal;word-break:break-all;">${escapeHtml(subItem.type)}:</span>`,
            );
            lines.push(
              `<div style="width:150px;white-space:normal;word-break:break-all;">${escapeHtml(subItem.content)}</div>`,
            );
          });
          // lines.push(
          //   `<div style="width:150px;white-space:normal;word-break:break-all;">${item}</div>`,
          // );
        }
        return lines.join('');
      });
    if (this._flash) this._flashStartTime = performance.now();
    // options.viewer.scene.primitives.add(this);
    this._initHover();
    if (this._popup) this._createPopupEl();
  }

  update(frameState: unknown): void {
    if (this._destroyed) return;
    this._throttle();
    this._applyFlashScale();
    // Cesium 运行时传递帧状态，但公开声明未暴露该参数；在此限定内部接口边界。
    (this._billboardCollection.update as (state: unknown) => void)(frameState);
  }

  setData(items: IconItem[]): void {
    if (this._destroyed) return;
    const newMap = new Map(items.map((i) => [i.id, i]));

    // Remove items that no longer exist
    for (const [id] of this._items) {
      if (!newMap.has(id)) {
        const internal = this._items.get(id)!;
        this._billboardCollection.remove(internal.billboard);
        this._items.delete(id);
      }
    }

    // Add or update items
    for (const item of items) {
      const icon = this._riskLevelIcons.get(item.riskLevel);
      const position = Cesium.Cartesian3.fromDegrees(
        item.lon,
        item.lat,
        item.height ?? 0,
      );
      const existing = this._items.get(item.id);

      if (existing) {
        existing.data = item;
        existing.cartesian = position;
        existing.billboard.position = position;
        if (icon) existing.billboard.image = icon;
        existing.billboard.show = true;
      } else {
        const billboard = this._billboardCollection.add({
          id: item.id,
          position,
          image: icon ?? '',
          scale: 1.0,
          show: true,
        });
        this._items.set(item.id, {
          data: item,
          billboard,
          cartesian: position,
        });
      }
    }
  }

  setFlash(flash: boolean): void {
    if (this._flash === flash) return;
    this._flash = flash;
    if (flash) {
      this._flashStartTime = performance.now();
    } else {
      this._flashScale = 1.0;
      for (const [, internal] of this._items) {
        internal.billboard.scale = 1.0;
      }
    }
  }

  removeItemsByIds(ids: (string | number)[]): void {
    for (const id of ids) {
      const internal = this._items.get(id);
      if (internal) {
        this._billboardCollection.remove(internal.billboard);
        this._items.delete(id);
      }
    }
  }

  destroy(): void {
    if (this._destroyed) return;
    this._destroyed = true;
    this._flash = false;
    this._destroyHover();
    this._destroyPopupEl();
    this._viewer.scene.primitives.remove(this);
    this._billboardCollection.removeAll();
    this._items.clear();
  }

  // ---- Clustering (throttled) ----

  private _throttle(): void {
    const now = performance.now();
    if (now - this._lastThrottleTime < 200) return;
    this._lastThrottleTime = now;
    this._cluster();
  }

  private _cluster(): void {
    if (this._items.size === 0) return;

    const scene = this._viewer.scene;
    const cameraPosition = this._viewer.camera.position;

    type ClusterEntry = {
      id: string | number;
      screenPos: Cesium.Cartesian2 | undefined;
      cartesian: Cesium.Cartesian3;
      riskLevel: number;
      hidden: boolean;
    };

    const entries: ClusterEntry[] = [];
    for (const [id, internal] of this._items) {
      const screenPos = Cesium.SceneTransforms.worldToWindowCoordinates(
        scene,
        internal.cartesian,
      );
      entries.push({
        id,
        screenPos: screenPos ?? undefined,
        cartesian: internal.cartesian,
        riskLevel: internal.data.riskLevel,
        hidden: false,
      });
    }

    // 屏幕距离平方与阈值平方比较，避免逐对开方；单位为像素平方。
    const minDistSq = this._minPixelDistance * this._minPixelDistance;

    for (let i = 0; i < entries.length; i++) {
      if (entries[i].hidden) continue;
      if (!entries[i].screenPos) {
        entries[i].hidden = true;
        continue;
      }

      for (let j = i + 1; j < entries.length; j++) {
        if (entries[j].hidden) continue;
        if (!entries[j].screenPos) {
          entries[j].hidden = true;
          continue;
        }

        const dx = entries[i].screenPos!.x - entries[j].screenPos!.x;
        const dy = entries[i].screenPos!.y - entries[j].screenPos!.y;
        if (dx * dx + dy * dy >= minDistSq) continue;

        // Too close — keep the higher-priority item
        let hideIdx: number;
        if (entries[j].riskLevel > entries[i].riskLevel) {
          hideIdx = i;
        } else if (entries[j].riskLevel < entries[i].riskLevel) {
          hideIdx = j;
        } else {
          // Same riskLevel — keep the one closer to camera
          const iDist = Cesium.Cartesian3.distance(
            entries[i].cartesian,
            cameraPosition,
          );
          const jDist = Cesium.Cartesian3.distance(
            entries[j].cartesian,
            cameraPosition,
          );
          hideIdx = jDist < iDist ? i : j;
        }

        entries[hideIdx].hidden = true;
        if (hideIdx === i) break; // i is hidden, stop checking j against i
      }
    }

    // Apply visibility
    for (const e of entries) {
      const internal = this._items.get(e.id);
      if (internal) internal.billboard.show = !e.hidden;
    }
  }

  // ---- Flash animation (linear interpolation, triangle wave) ----

  private static readonly FLASH_MIN_SCALE = 0.5;
  private static readonly FLASH_MAX_SCALE = 1.0;
  private static readonly FLASH_PERIOD_MS = 1000; // one full cycle

  private _applyFlashScale(): void {
    if (!this._flash) return;
    const elapsed = performance.now() - this._flashStartTime;
    // t 为周期内归一化时间，三角波从 0 到 1 再回到 0，使缩放首尾连续。
    const t =
      (elapsed % IconPrimitive.FLASH_PERIOD_MS) / IconPrimitive.FLASH_PERIOD_MS;
    const wave = t < 0.5 ? t * 2 : 2 - t * 2; // 0→1→0
    this._flashScale =
      IconPrimitive.FLASH_MIN_SCALE +
      wave * (IconPrimitive.FLASH_MAX_SCALE - IconPrimitive.FLASH_MIN_SCALE);

    for (const [, internal] of this._items) {
      if (internal.billboard.show) {
        internal.billboard.scale = this._flashScale;
      }
    }
  }

  // ---- Hover event ----

  private _initHover(): void {
    this._handler = new Cesium.ScreenSpaceEventHandler(
      this._viewer.scene.canvas,
    );
    this._handler.setInputAction(
      (movement: { endPosition: Cesium.Cartesian2 }) => {
        const picked = this._viewer.scene.pick(movement.endPosition);
        if (picked && picked.id != null) {
          const internal = this._items.get(picked.id);
          if (internal) {
            this._onHover({
              item: { ...internal.data },
              screenX: movement.endPosition.x,
              screenY: movement.endPosition.y,
            });
            this._showPopup(
              internal.data,
              movement.endPosition.x,
              movement.endPosition.y,
            );
            return;
          }
        }
        this._onHover(null);
        this._hidePopup();
      },
      Cesium.ScreenSpaceEventType.MOUSE_MOVE,
    );
  }

  private _destroyHover(): void {
    if (this._handler) {
      this._handler.destroy();
      this._handler = null;
    }
  }

  // ---- Popup DOM ----

  private _createPopupEl(): void {
    const el = document.createElement('div');
    el.className = 'icon-primitive-popup';
    Object.assign(el.style, {
      position: 'absolute',
      zIndex: '9999',
      pointerEvents: 'none',
      display: 'none',
      padding: '10px 14px',
      borderRadius: '6px',
      background: 'rgba(6, 45, 112, 0.85)',
      border: '1px solid rgba(255, 255, 255, 0.3)',
      color: '#e0e6f0',
      fontSize: '13px',
      lineHeight: '1.6',
      whiteSpace: 'nowrap',
      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.4)',
      transition: 'opacity 0.15s',
    });
    // Arrow element
    const arrow = document.createElement('div');
    arrow.className = 'icon-primitive-popup-arrow';
    Object.assign(arrow.style, {
      position: 'absolute',
      left: '50%',
      width: '0',
      height: '0',
      borderStyle: 'solid',
      transform: 'translateX(-50%)',
    });
    el.appendChild(arrow);
    const container = this._viewer.container as HTMLElement;
    container.style.position = 'relative';
    container.appendChild(el);
    this._popupEl = el;
  }

  private _destroyPopupEl(): void {
    if (this._popupEl) {
      this._popupEl.remove();
      this._popupEl = null;
    }
  }

  private static readonly ARROW_SIZE = 6;

  private _showPopup(item: IconItem, x: number, y: number): void {
    if (!this._popup || !this._popupEl) return;
    // Render content into the first child slot (before arrow)
    const arrow = this._popupEl.querySelector(
      '.icon-primitive-popup-arrow',
    ) as HTMLDivElement;
    const contentEl = this._popupEl.querySelector(
      '.icon-primitive-popup-content',
    ) as HTMLDivElement;
    if (!contentEl) {
      const c = document.createElement('div');
      c.className = 'icon-primitive-popup-content';
      this._popupEl.insertBefore(c, arrow);
    }
    const content = this._popupEl.querySelector(
      '.icon-primitive-popup-content',
    )!;
    content.innerHTML = this._popupRender(item);
    this._popupEl.style.display = 'block';

    const SZ = IconPrimitive.ARROW_SIZE;
    const container = this._viewer.container as HTMLElement;
    const rect = container.getBoundingClientRect();
    const popW = this._popupEl.offsetWidth;
    const popH = this._popupEl.offsetHeight;

    let left = x - rect.left - popW / 2;
    let top = y - rect.top - popH - SZ;
    const flipped = top < 0;
    if (flipped) top = y - rect.top + SZ;
    // Clamp horizontal
    if (left < 0) left = 4;
    if (left + popW > rect.width) left = rect.width - popW - 4;

    // Arrow: calculate horizontal offset to point at cursor
    const cursorLocalX = x - rect.left - left;
    const arrowLeft = Math.max(SZ + 4, Math.min(popW - SZ - 4, cursorLocalX));
    arrow.style.left = `${arrowLeft}px`;

    if (!flipped) {
      // Arrow on bottom edge, pointing down
      arrow.style.top = '100%';
      arrow.style.bottom = 'auto';
      arrow.style.borderWidth = `${SZ}px ${SZ}px 0 ${SZ}px`;
      arrow.style.borderColor =
        'rgba(6, 45, 112, 0.85) transparent transparent transparent';
    } else {
      // Arrow on top edge, pointing up
      arrow.style.top = 'auto';
      arrow.style.bottom = '100%';
      arrow.style.borderWidth = `0 ${SZ}px ${SZ}px ${SZ}px`;
      arrow.style.borderColor =
        'transparent transparent rgba(6, 45, 112, 0.85) transparent';
    }

    this._popupEl.style.left = `${left}px`;
    this._popupEl.style.top = `${top}px`;
  }

  private _hidePopup(): void {
    if (this._popupEl) {
      this._popupEl.style.display = 'none';
      const arrow = this._popupEl.querySelector(
        '.icon-primitive-popup-arrow',
      ) as HTMLDivElement;
      if (arrow) {
        arrow.style.borderWidth = '0';
        arrow.style.borderColor = 'transparent';
      }
    }
  }
}
