import dayjs from 'dayjs';

export type LabelStyle = 'HH:mm' | 'HH:mm:ss' | 'YYYY-MM-DD HH:mm' | 'YYYY-MM-DD HH:mm:ss';

export interface TimelineOptions {
  // canAdvance 由宿主判断产品是否已加载，独立引擎不依赖具体产品库。
  canAdvance?: () => boolean;
  scope?: number;          // 范围（单位：秒）
  tickInterval?: number;   // 刻度间隔（单位：秒）
  edgeThreshold?: number;
  scrollSpeed?: number;    // 滚动速度（单位：秒）
  labelStyle?: LabelStyle;
  latestTime?: number;     // 最新时间戳（单位：秒）
  refresh?: boolean;
  multiplier?: number;
  minMultiplier?: number;  // 播放核心定时器毫秒间隔
  step?: number;
}

interface TimelineDOM {
  bubble: HTMLDivElement;
  track: HTMLDivElement;
  hoverBubble: HTMLDivElement;
  boundary: HTMLDivElement;
  labelLayer: HTMLDivElement;
}

export class TimelineEngine {
  public container: HTMLElement;
  // canAdvance 在每次播放推进前检查，避免宿主尚未加载完成时堆积请求。
  public canAdvance: () => boolean;
  public scope: number;
  public tickInterval: number;
  public edgeThreshold: number;
  public scrollSpeed: number;
  public labelStyle: LabelStyle;
  public latestTime: number = 0;
  public refresh: boolean;
  public updateTimeTimer: ReturnType<typeof setInterval> | null = null;
  public checkPlay: boolean = false;
  public multiplier: number;
  public minMultiplier: number;
  public step: number;
  public simpleTimeline: boolean = false;

  #windowStartTime: number = 0; // 视窗开始时间（单位：秒）
  #selectedTime: number = 0;    // 选中游标时间（单位：秒）
  #containerWidth: number;
  #pointerX: number = 0;
  #isDragging: boolean = false;
  #animationFrameId: number | null = null;
  #dom!: TimelineDOM;
  #resizeObserver: ResizeObserver | null = null;

  #playTimer: ReturnType<typeof setInterval> | null = null;
  #emitTimer: ReturnType<typeof setTimeout> | null = null;

  // 核心：用来缓存上一次成功触发的区间，防止重复调用
  #lastEmittedRange: { startTime: number; stopTime: number } | null = null;

  // onChange 将选中时间交给宿主组件，替代机场项目的全局产品触发器。
  onChange: ((value: { currentTime: Date; baseTime: Date; isFuture: boolean }) => void) | null = null;
  #dragCleanup: (() => void) | null = null;

  changePlayHandler: ((play: boolean) => void) | null = null;
  onRangeChangeHandler: ((range: { startTime: number; stopTime: number }) => void | Promise<void>) | null = null;

  constructor(targetElement: HTMLElement, options: TimelineOptions = {}) {
    if (!targetElement) throw new Error('TimelineEngine: 必须提供一个有效的宿主 DOM 元素');

    const {
      scope = 3 * 60 * 60,
      tickInterval = 5 * 60,
      edgeThreshold = 0,
      scrollSpeed = 2 * 60,
      labelStyle = 'YYYY-MM-DD HH:mm:ss',
      refresh = false,
      multiplier = 1,
      minMultiplier = 50,
      step = 60
    } = options;

    this.container = targetElement;
    this.canAdvance = options.canAdvance ?? (() => true);
    this.scope = scope;
    this.tickInterval = tickInterval;
    this.edgeThreshold = edgeThreshold;
    this.scrollSpeed = scrollSpeed;
    this.labelStyle = labelStyle;
    this.refresh = refresh;
    this.multiplier = multiplier;
    this.minMultiplier = minMultiplier;
    this.step = step;

    this.#containerWidth = this.container.clientWidth || 1000;

    this.#injectStyles();
    this.#buildDOM();
    this.#bindEvents();
  }

  // 动态属性：当前屏幕中渲染的总可见时间范围
  get #visibleScope(): number {
    return this.scope + (this.simpleTimeline ? 3600 : 0);
  }

  // 每秒像素比
  get #pxPerSec(): number {
    // 可见秒数映射到容器像素，时间差乘此比例得到刻度和游标的位置。
    return this.#containerWidth / this.#visibleScope;
  }

  // 时间轴允许的有效最大右边界
  get #effectiveMaxTime(): number {
    return this.latestTime + (this.simpleTimeline ? 3600 : 0);
  }

  public get selectedTime(): number {
    return this.#selectedTime;
  }

  /**
   * 更新播放速度
   */
  public changeMultiple(speed: number) {
    if (Math.abs(speed) === 0) return;
    this.multiplier = speed;
    if (this.checkPlay) {
      this.createPlayListener();
    }
  }

  public play() {
    if (this.checkPlay) {
      this.removePlayListener();
    } else {
      this.createPlayListener();
    }
    return this.checkPlay;
  }

  public stop() {
    return this.removePlayListener();
  }

  public createPlayListener() {
    this.removePlayListener();
    this.checkPlay = true;
    this.#playTimer = setInterval(() => {
      // 产品观察者完成当前帧加载后才推进，避免快档播放堆积请求。
      if (this.latestTime && this.canAdvance()) {
        this.#playEvent();
      }
    }, this.multiplier * this.minMultiplier);
    this.changePlayHandler?.(this.checkPlay);
  }

  public removePlayListener() {
    if (this.#playTimer) {
      clearInterval(this.#playTimer);
      this.#playTimer = null;
    }
    this.checkPlay = false;
    this.changePlayHandler?.(this.checkPlay);
    return this.checkPlay;
  }

  /**
   * 自动播放事件
   */
  #playEvent() {
    if (this.#isDragging) return;

    let newTime = this.#selectedTime + this.step;
    const maxTime = Math.min(this.#windowStartTime + this.#visibleScope, this.#effectiveMaxTime);

    if (newTime > maxTime) {
      newTime = this.#windowStartTime;
    }

    this.#selectedTime = newTime;
    this.#pointerX = (this.#selectedTime - this.#windowStartTime) * this.#pxPerSec;
    this.render(false, true);
  }

  /**
   * 向右快进
   */
  public forward(): boolean {
    if (!this.#judgmentTimeConditionIsSatisfied()) return false;
    if (this.#selectedTime >= this.#effectiveMaxTime) return false;

    let newTime = this.#selectedTime + this.step;
    if (newTime > this.#effectiveMaxTime) {
      newTime = this.#effectiveMaxTime;
    }

    const maxVisibleTime = this.#windowStartTime + this.#visibleScope;

    if (newTime > maxVisibleTime) {
      this.#selectedTime = newTime;
      this.#windowStartTime = this.#selectedTime - this.#visibleScope;
      this.#pointerX = this.#containerWidth;
      this.render(true, true);
    } else {
      this.setSelectedTime(newTime, true);
    }
    return true;
  }

  /**
   * 向左快退
   */
  public back(): boolean {
    if (!this.#judgmentTimeConditionIsSatisfied()) return false;

    const newTime = this.#selectedTime - this.step;

    if (newTime < this.#windowStartTime) {
      this.#selectedTime = newTime;
      this.#windowStartTime = this.#selectedTime;
      this.#pointerX = 0;
      this.render(true, true);
    } else {
      this.setSelectedTime(newTime, true);
    }
    return true;
  }

  public setStep(second: number) {
    this.step = second;
  }

  public setSimpleTimeline(value: boolean) {
    this.simpleTimeline = value;

    // 如果关闭了未来预测区间，且游标正处于未来时间，则强制重置回起报时间
    if (!value && this.#selectedTime > this.latestTime) {
      this.#selectedTime = this.latestTime;
    }

    this.#centerWindow();
    this.render(true, true);

    this.#dom.boundary.style.display = value ? 'block':'none';
  }

  #judgmentTimeConditionIsSatisfied() {
    return !!this.latestTime && !!this.#selectedTime;
  }

  #centerWindow() {
    if (!this.#judgmentTimeConditionIsSatisfied()) return;

    if (this.simpleTimeline) {
      if (this.#selectedTime <= this.#effectiveMaxTime && this.#selectedTime >= (this.#effectiveMaxTime - this.#visibleScope)) {
        //当前选中的时间就在时间轴显示的范围内
        this.#windowStartTime = this.#effectiveMaxTime - this.#visibleScope;
        this.#pointerX = (this.#selectedTime - this.#windowStartTime) * this.#pxPerSec;
      } else {
        //当前时间不在时间轴范围内，就需要重新计算时间轴的起始时间，并且更新光标的位置
        this.#windowStartTime = this.#selectedTime - this.#visibleScope / 2;
        this.#pointerX = (this.#selectedTime - this.#windowStartTime) * this.#pxPerSec;
      }
      return;
    }

    this.#windowStartTime = this.#selectedTime - this.scope / 2;

    if (this.#windowStartTime + this.scope > this.latestTime) {
      this.#windowStartTime = this.latestTime - this.scope;
    }

    this.#pointerX = (this.#selectedTime - this.#windowStartTime) * this.#pxPerSec;
  }

  public setLatestTime(ts: number): void {
    // this.latestTime = Math.round(ts / 60) * 60;
    this.latestTime = ts;
    this.#centerWindow();
    this.render(true, true);
  }

  public setSelectedTime(ts: number, keepWindow: boolean = false): void {
    // this.#selectedTime = Math.round((ts / 60) * 60);
    this.#selectedTime = ts;
    if (keepWindow) {
      this.#pointerX = (this.#selectedTime - this.#windowStartTime) * this.#pxPerSec;
      this.render(false, false);
    } else {
      this.#centerWindow();
      this.render(true, true);
    }
  }

  public setScope(value: number): void {
    this.scope = value;
    this.#centerWindow();
    this.render(true, true);
  }

  /**
   * 判断时间区间是否发生实质变化
   */
  async #emitRangeChange() {
    if (!this.onRangeChangeHandler) return;

    const currentStartTime = this.#windowStartTime;
    const currentStopTime = this.#windowStartTime + this.#visibleScope;

    if (
      this.#lastEmittedRange &&
      this.#lastEmittedRange.startTime === currentStartTime &&
      this.#lastEmittedRange.stopTime === currentStopTime
    ) {
      return;
    }

    this.#lastEmittedRange = {
      startTime: currentStartTime,
      stopTime: currentStopTime
    };
    await this.onRangeChangeHandler({
      startTime: currentStartTime,
      stopTime: currentStopTime
    });
  }

  // 仅通知组件宿主，由宿主决定如何发布业务事件，保持引擎独立。
  #publish(value: { currentTime: Date; baseTime: Date; isFuture: boolean }) {
    this.onChange?.(value);
  }

  #emit(currentTime: number) {
    this.#publish({
      currentTime: dayjs.unix(currentTime).toDate(),
      baseTime: dayjs.unix(this.latestTime).toDate(),    // 起报时间
      isFuture: currentTime > this.latestTime            // 是否是未来时间
    });
  }

  public async render(updateScale: boolean = false, immediateNotify: boolean = false): Promise<void> {
    if (!this.#judgmentTimeConditionIsSatisfied()) return;

    // 更新游标与气泡
    this.#dom.bubble.style.left = `${this.#pointerX}px`;
    this.#dom.bubble.innerText = this.formatTime(this.#selectedTime);

    // 更新客观临界线位置
    const boundaryX = (this.latestTime - this.#windowStartTime) * this.#pxPerSec;
    if (boundaryX >= 0 && boundaryX <= this.#containerWidth) {
      this.#dom.boundary.style.left = `${boundaryX}px`;
      this.#dom.boundary.style.display = this.simpleTimeline? 'block' : 'none';
    } else {
      this.#dom.boundary.style.display = 'none';
    }

    if (updateScale) {
      this.#renderScale();
    }

    if (this.#emitTimer) {
      clearTimeout(this.#emitTimer);
      this.#emitTimer = null;
    }

    if (immediateNotify) {
      await this.#emitRangeChange();
      this.#emit(this.#selectedTime);
    } else {
      this.#emitTimer = setTimeout(async () => {
        await this.#emitRangeChange();
        this.#emit(this.#selectedTime);
      }, 100);
    }
  }

  #renderScale(): void {
    // 起点向下对齐刻度间隔并向两侧多绘制两个刻度，保证窗口平移后边缘仍有连续刻度。
    const startSec = Math.floor(this.#windowStartTime / this.tickInterval) * this.tickInterval - this.tickInterval * 2;
    const endSec = startSec + this.#visibleScope + this.tickInterval * 4;

    let ticksHtml = '';
    let labelsHtml = '';

    for (let time = startSec; time <= endSec; time += this.tickInterval) {
      const date = new Date(time * 1000);
      const mins = date.getMinutes();

      let type = 'min-small';
      let label = '';

      if (mins === 0) {
        type = 'hour-big';
        label = `${String(date.getHours()).padStart(2, '0')}:00`;
      } else if (mins === 30) {
        label = `${String(date.getHours()).padStart(2, '0')}:30`;
      } else if (mins % 10 === 0) {
        type = 'min-big';
        label = `${String(date.getHours()).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
      }

      const leftPx = (time - this.#windowStartTime) * this.#pxPerSec;
      const stateClass = time < this.latestTime ? 'past' : 'future';

      ticksHtml += `<div class='v-tick ${type} ${stateClass}' style='left: ${leftPx}px'></div>`;

      if (label) {
        labelsHtml += `<span class='v-tick-label' style='left: ${leftPx}px'>${label}</span>`;
      }
    }

    this.#dom.track.innerHTML = ticksHtml;
    this.#dom.labelLayer.innerHTML = labelsHtml;
  }

  public toggleRefresh(newRefresh: boolean) {
    this.refresh = newRefresh;
  }

  public getCondition() {
    return {
      startTime: this.#windowStartTime,
      stopTime: this.#windowStartTime + this.#visibleScope
    };
  }

  public formatTime(ts: number): string {
    return dayjs.unix(ts).format(this.labelStyle);
  }

  /**
   * 修改时间轴指针当前时间 用于socket自动更新时间轴
   * @author WangLiZhi (Adapted & Secured)
   * @public
   * @param time 最新时间轴时间
   * @param custom 自定义附加到触发事件的对象
   */
  public async updateTimeBySocket(time: Date, custom: Record<string, unknown> = {}): Promise<void> {
    const socketTimeSec = Math.round(time.getTime() / 1000);
    if (socketTimeSec <= 0) return;

    // 核心防线：若最新时间轴数据从未初始化，用当前合法 Socket 时间赋初值，防范 0 (1970年)
    if (this.latestTime === 0) this.latestTime = socketTimeSec;
    if (this.#selectedTime === 0) this.#selectedTime = socketTimeSec;

    // 1. 时间轴开启了自动刷新
    if (this.refresh) {
      if (socketTimeSec > this.latestTime) {
        this.latestTime = socketTimeSec;

        if (!this.checkPlay) {
          this.#selectedTime = this.latestTime;
        }

        this.#centerWindow();
        this.render(true, false);

        if (!this.checkPlay) {
          if (this.#emitTimer) {
            clearTimeout(this.#emitTimer);
            this.#emitTimer = null;
          }
          await this.#emitRangeChange();
          this.#publish({
            currentTime: dayjs.unix(this.#selectedTime).toDate(),
            baseTime: dayjs.unix(this.latestTime).toDate(),
            isFuture: this.#selectedTime > this.latestTime,
            ...custom
          });
        }
      } else if (!this.checkPlay) {
        // 核心防线：在切替刷新的瞬态下强制同步游标时间，杜绝脏数据外泄
        this.#selectedTime = this.latestTime;

        this.#centerWindow();
        this.render(true, false);

        if (this.#emitTimer) {
          clearTimeout(this.#emitTimer);
          this.#emitTimer = null;
        }
        await this.#emitRangeChange();
        this.#publish({
          currentTime: dayjs.unix(this.#selectedTime).toDate(),
          baseTime: dayjs.unix(this.latestTime).toDate(),
          isFuture: this.#selectedTime > this.latestTime,
          ...custom
        });
      }
    } else if (socketTimeSec > this.latestTime) {
      this.latestTime = socketTimeSec;
    }
  }

  public destroy(): void {
    this.#dragCleanup?.();
    this.#isDragging = false;
    this.removePlayListener();
    if (this.#emitTimer) {
      clearTimeout(this.#emitTimer);
    }
    this.#stopScroll();
    this.#resizeObserver?.disconnect();
    this.container.innerHTML = '';
    this.container.removeEventListener('mousedown', this.#containerMouseDown);
    this.container.removeEventListener('mousemove', this.#containerMousemove);
    this.container.removeEventListener('mouseleave', this.#containerMouseleave);
  }

  #buildDOM(): void {
    this.container.classList.add('v-timeline-wrapper');

    const bubble = document.createElement('div');
    bubble.className = 'v-timeline-bubble';

    const hoverBubble = document.createElement('div');
    hoverBubble.className = 'v-timeline-bubble v-timeline-hover-bubble';

    const track = document.createElement('div');
    track.className = 'v-timeline-track';

    const labelLayer = document.createElement('div');
    labelLayer.className = 'v-timeline-labels';

    const boundary = document.createElement('div');
    boundary.className = 'v-timeline-boundary';
    boundary.innerHTML = `
      <div class='v-boundary-indicator'>
        <span class='v-past'>过去◄</span>
        <span class='v-future'>►未来</span>
      </div>
    `;

    this.container.appendChild(bubble);
    this.container.appendChild(hoverBubble);
    this.container.appendChild(track);
    this.container.appendChild(labelLayer);
    this.container.appendChild(boundary);

    this.#dom = {
      bubble: bubble as HTMLDivElement,
      hoverBubble: hoverBubble as HTMLDivElement,
      track: track as HTMLDivElement,
      labelLayer: labelLayer as HTMLDivElement,
      boundary: boundary as HTMLDivElement
    };
  }

  #bindEvents(): void {
    this.container.addEventListener('mousedown', this.#containerMouseDown);
    this.container.addEventListener('mousemove', this.#containerMousemove);
    this.container.addEventListener('mouseleave', this.#containerMouseleave);

    this.#resizeObserver = new ResizeObserver(([entry]) => {
      if (!entry) return;
      this.#containerWidth = entry.contentRect.width || this.container.clientWidth;
      if (this.#judgmentTimeConditionIsSatisfied()) {
        this.#pointerX = (this.#selectedTime - this.#windowStartTime) * this.#pxPerSec;
        this.render(true, false);
      }
    });
    this.#resizeObserver.observe(this.container);
  }

  #containerMouseDown = (e: MouseEvent): void => {
    if (!this.#judgmentTimeConditionIsSatisfied()) return;
    const rect = this.container.getBoundingClientRect();
    // rect.width 是缩放后的屏幕宽度，containerWidth 是布局宽度；按比例还原坐标，避免首页缩放时选择时间偏移。
    const clickX = (e.clientX - rect.left) * this.#containerWidth / rect.width;

    const rawTime = this.#windowStartTime + clickX / this.#pxPerSec;
    // 将连续时间对齐到当前步长（秒），使点击、拖动与前后步进使用相同的时次。
    const snappedTime = Math.round(rawTime / this.step) * this.step;

    this.#selectedTime = Math.min(snappedTime, this.#effectiveMaxTime);
    this.#pointerX = (this.#selectedTime - this.#windowStartTime) * this.#pxPerSec;

    this.render(false, false);
    this.#startDrag();
  };

  #containerMousemove = (e: MouseEvent): void => {
    if (!this.#judgmentTimeConditionIsSatisfied()) return;
    const rect = this.container.getBoundingClientRect();
    const hoverX = (e.clientX - rect.left) * this.#containerWidth / rect.width;

    if (hoverX < 0 || hoverX > this.#containerWidth) {
      this.#dom.hoverBubble.style.display = 'none';
      return;
    }

    const rawHoverTime = this.#windowStartTime + hoverX / this.#pxPerSec;
    const snappedHoverTime = Math.round(rawHoverTime / this.step) * this.step;

    const finalHoverTime = Math.min(snappedHoverTime, this.#effectiveMaxTime);
    const snappedHoverX = (finalHoverTime - this.#windowStartTime) * this.#pxPerSec;

    this.#dom.hoverBubble.innerText = this.formatTime(finalHoverTime);
    this.#dom.hoverBubble.style.left = `${snappedHoverX}px`;
    this.#dom.hoverBubble.style.display = 'block';
  };

  #containerMouseleave = () => {
    if (!this.#dom) return;
    this.#dom.hoverBubble.style.display = 'none';
  };

  #startDrag(): void {
    this.#dragCleanup?.();
    this.#isDragging = true;

    const onMouseMove = (e: MouseEvent) => {
      const rect = this.container.getBoundingClientRect();
      const mouseX = (e.clientX - rect.left) * this.#containerWidth / rect.width;
      const boundedX = Math.max(0, Math.min(this.#containerWidth, mouseX));

      const rawTime = this.#windowStartTime + boundedX / this.#pxPerSec;
      // 将连续时间对齐到当前步长（秒），使点击、拖动与前后步进使用相同的时次。
    const snappedTime = Math.round(rawTime / this.step) * this.step;

      this.#selectedTime = Math.min(snappedTime, this.#effectiveMaxTime);
      this.#pointerX = (this.#selectedTime - this.#windowStartTime) * this.#pxPerSec;

      this.render(false, false);
      this.#checkEdgeAndScroll();
    };

    const onMouseUp = () => {
      this.#isDragging = false;
      this.#stopScroll();
      this.render(false, true);

      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    this.#dragCleanup = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  }

  #checkEdgeAndScroll(): void {
    if (!this.#isDragging) return;

    let delta = 0;
    if (this.#pointerX >= this.#containerWidth - this.edgeThreshold) {
      delta = this.scrollSpeed;
    } else if (this.#pointerX <= this.edgeThreshold) {
      delta = -this.scrollSpeed;
    }

    if (delta !== 0) {
      this.#windowStartTime += delta;

      if (this.#windowStartTime + this.#visibleScope > this.#effectiveMaxTime) {
        this.#windowStartTime = this.#effectiveMaxTime - this.#visibleScope;
      }

      this.#selectedTime = Math.min(this.#selectedTime + delta, this.#effectiveMaxTime);
      this.#pointerX = (this.#selectedTime - this.#windowStartTime) * this.#pxPerSec;

      this.render(true, false);
      if (!this.#animationFrameId) {
        this.#animationFrameId = requestAnimationFrame(() => {
          this.#animationFrameId = null;
          this.#checkEdgeAndScroll();
        });
      }
    } else {
      this.#stopScroll();
    }
  }

  #stopScroll(): void {
    if (this.#animationFrameId) {
      cancelAnimationFrame(this.#animationFrameId);
      this.#animationFrameId = null;
    }
  }

  #injectStyles(): void {
    if (document.getElementById('v-timeline-core-styles')) return;
    const style = document.createElement('style');
    style.id = 'v-timeline-core-styles';
    style.textContent = `
      .v-timeline-wrapper {
        position: relative;
        width: 100%;
        height: 30px;
        background: rgba(8, 30, 69, 0.85);
        user-select: none;
        box-sizing: border-box;
        overflow: visible;
        border: 1px solid rgba(230, 239, 255, 0.2);
        border-radius: 30px;
      }

      .v-timeline-track {
        position: absolute;
        left: 0;
        top: 0;
        width: 100%;
        height: 16px;
        cursor: pointer;
        overflow: hidden;
      }

      .v-timeline-track::after{
        content: '';
        position: absolute;
        width: 100%;
        height: 6px;
        background: rgba(49, 128, 236, 0.3);
        left: 0;
        bottom: 0;
      }

      .v-timeline-labels {
        position: absolute;
        left: 0;
        bottom: 0;
        width: 100%;
        height: 14px;
        overflow: hidden;
        pointer-events: none;
      }

      .v-tick {
        position: absolute;
        bottom: 0;
        width: 1px;
        background-color: rgba(255, 255, 255, 0.3);
      }
      .v-tick.past { background-color: #0088cc; }
      .v-tick.future { background-color: #ff9900; }

      .min-small { height: 3px; }
      .min-big { height: 6px;}
      .hour-big { height: 16px; }

      .v-tick-label {
        position: absolute;
        bottom: 0;
        transform: translateX(-50%);
        color: #FFFFFF;
        font-size: 11px;
        white-space: nowrap;
        line-height: 12px;
        pointer-events: none;
      }

      .v-timeline-bubble {
        position: absolute;
        top: -28px;
        transform: translateX(-50%);
        background-color: #FFD304;
        color: #000;
        padding: 2px 6px;
        font-size: 11px;
        border-radius: 4px;
        white-space: nowrap;
        pointer-events: none;
        z-index: 50;
        font-weight: bold;
        filter: drop-shadow(0 0 1px #000);
      }
      .v-timeline-bubble::after {
        content: '';
        position: absolute;
        display: block;
        width: 0px;
        height: 0px;
        border: 5px solid transparent;
        border-top-color: #FFD304;
        bottom:-10px;
        left: 50%;
        transform: translateX(-50%);
      }
      .v-timeline-bubble::before {
        content: '';
        position: absolute;
        display: block;
        width: 2px;
        height: 28px;
        top: 28px;
        background-color: #ffcc00;
        box-shadow: 0 0 4px #ffcc00;
        left: 50%;
        transform: translateX(-50%);
      }
      .v-timeline-hover-bubble {
        z-index: 60;
        display: none;
      }

      .v-timeline-boundary {
        position: absolute; top: 0; height: 26px; transform: translateX(-50%); pointer-events: none; z-index: 20;
      }
      .v-boundary-indicator {
        position: absolute; top: 0; left: 50%; transform: translateX(-50%);
        display: flex; align-items: center; white-space: nowrap; font-size: 9px;
        border-top: none;     gap:10px;
      }
      .v-boundary-indicator .v-past { font-size: 8px; margin: 0 2px;color:#53D6D7; }
      .v-boundary-indicator .v-future { font-size: 8px; margin: 0 2px; color:#FFD304;}
      .v-boundary-indicator::before {
        content: '';
        position: absolute;
        width:6px;
        height:8px;
        background: #53D6D7;
        clip-path: polygon(0 0, 100% 0, 100% 70%, 50% 100%, 0 70%);
        top:3px;
        left:50%;
        transform: translateX(-50%)
      }
    `;
    document.head.appendChild(style);
  }
}