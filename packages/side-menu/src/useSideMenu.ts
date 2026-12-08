import { computed, nextTick, ref } from 'vue';
import type {
  ScrollToSectionOptions,
  SideMenuNavItem,
  SideMenuSection,
  UseSideMenuOptions,
} from './types';

function resolveAnchorKey(section: SideMenuSection): string {
  return section.anchorKey || section.key;
}

export function useSideMenu(options: UseSideMenuOptions = {}) {
  const {
    defaultOpen = true,
    defaultActiveAnchor = '',
    getSections,
    defaultExpandedKeys,
    allowDeselectAnchor = true,
  } = options;

  const open = ref<boolean>(defaultOpen);
  const activeAnchor = ref<string>(defaultActiveAnchor);

  const initialSections = getSections ? getSections() : [];
  const expandedKeys = ref<string[]>(
    defaultExpandedKeys
      ? [...defaultExpandedKeys]
      : initialSections.map((item) => item.key),
  );

  const sections = computed<SideMenuSection[]>(() =>
    getSections ? getSections() : [],
  );

  const navItems = computed<SideMenuNavItem[]>(() =>
    sections.value.map((section) => ({
      key: resolveAnchorKey(section),
      label: section.title,
      icon: section.icon,
      iconSize: section.iconSize,
    })),
  );

  function toggleOpen(next?: boolean) {
    open.value = typeof next === 'boolean' ? next : !open.value;
  }

  function expandSection(key: string) {
    if (!expandedKeys.value.includes(key)) {
      expandedKeys.value = [...expandedKeys.value, key];
    }
  }

  function collapseSection(key: string) {
    expandedKeys.value = expandedKeys.value.filter((item) => item !== key);
  }

  function toggleSection(key: string) {
    if (expandedKeys.value.includes(key)) {
      collapseSection(key);
    } else {
      expandSection(key);
    }
  }

  function expandAll() {
    expandedKeys.value = sections.value.map((item) => item.key);
  }

  function collapseAll() {
    expandedKeys.value = [];
  }

  function ensureSectionExpandedByAnchor(anchorKey: string) {
    const matched = sections.value.find(
      (section) =>
        resolveAnchorKey(section) === anchorKey || section.key === anchorKey,
    );
    if (matched) {
      expandSection(matched.key);
    }
  }

  async function selectAnchor(
    anchorKey: string,
    actionOptions?: {
      scrollTo?: (
        key: string,
        scrollOptions?: ScrollToSectionOptions,
      ) => boolean | void;
      scrollOptions?: ScrollToSectionOptions;
      allowDeselect?: boolean;
      openDrawer?: boolean;
    },
  ) {
    const shouldAllowDeselect =
      actionOptions?.allowDeselect ?? allowDeselectAnchor;

    if (activeAnchor.value === anchorKey && shouldAllowDeselect) {
      activeAnchor.value = '';
      return;
    }

    activeAnchor.value = anchorKey;
    if (actionOptions?.openDrawer && !open.value) {
      open.value = true;
    }
    ensureSectionExpandedByAnchor(anchorKey);

    if (actionOptions?.scrollTo) {
      await nextTick();
      actionOptions.scrollTo(anchorKey, actionOptions.scrollOptions);
    }
  }

  return {
    open,
    activeAnchor,
    expandedKeys,
    sections,
    navItems,
    toggleOpen,
    expandSection,
    collapseSection,
    toggleSection,
    expandAll,
    collapseAll,
    ensureSectionExpandedByAnchor,
    selectAnchor,
  };
}
