const MOBILE_QUERY = '(max-width: 700px) and (pointer: coarse)';

export function calculateScheduleRowHeight({
  availableHeight,
  headerHeight,
  rowCount,
  rowGap = 0,
  minRowHeight = 31
}) {
  if (!Number.isFinite(rowCount) || rowCount < 1) return minRowHeight;
  const freeHeight = availableHeight - headerHeight - rowGap * (rowCount + 1);
  return Math.max(minRowHeight, freeHeight / rowCount);
}

export function initScheduleLayout() {
  const wrapper = document.querySelector('#schedule-view .table-wrapper');
  const table = document.getElementById('schedule');
  const privateSchedule = document.getElementById('private-schedule');
  const scheduleView = document.getElementById('schedule-view');
  if (!wrapper || !table || !privateSchedule || !scheduleView) return () => {};

  const media = window.matchMedia?.(MOBILE_QUERY);
  const isTargetViewport = () => media ? media.matches : window.innerWidth <= 700;
  let frame = 0;

  const clearFit = () => {
    wrapper.classList.remove('schedule-viewport-fit');
    wrapper.style.removeProperty('height');
    wrapper.style.removeProperty('--schedule-row-height');
    table.style.removeProperty('height');
  };

  const update = () => {
    if (
      !isTargetViewport() ||
      document.body.classList.contains('personal-mode') ||
      privateSchedule.hidden ||
      scheduleView.hidden ||
      wrapper.getClientRects().length === 0
    ) {
      clearFit();
      return;
    }

    const viewport = window.visualViewport;
    const viewportHeight = viewport?.height || document.documentElement.clientHeight || window.innerHeight;
    const viewportOffsetTop = viewport?.offsetTop || 0;
    const wrapperTop = Math.max(0, wrapper.getBoundingClientRect().top - viewportOffsetTop);
    const bodyBottomPadding = Number.parseFloat(getComputedStyle(document.body).paddingBottom) || 8;
    const availableHeight = Math.max(180, Math.floor(viewportHeight - wrapperTop - Math.max(8, bodyBottomPadding)));
    const headerHeight = table.tHead?.getBoundingClientRect().height || 0;
    const rowCount = table.tBodies[0]?.rows.length || 0;
    const spacingParts = getComputedStyle(table).borderSpacing.trim().split(/\s+/);
    const rowGap = Number.parseFloat(spacingParts[1] || spacingParts[0]) || 0;
    const rowHeight = calculateScheduleRowHeight({
      availableHeight,
      headerHeight,
      rowCount,
      rowGap,
      minRowHeight: 31
    });

    wrapper.style.height = availableHeight + 'px';
    wrapper.style.setProperty('--schedule-row-height', Math.round(rowHeight * 10) / 10 + 'px');
    table.style.height = '100%';
    wrapper.classList.add('schedule-viewport-fit');
  };

  const scheduleUpdate = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => {
      frame = 0;
      update();
    });
  };

  const resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(scheduleUpdate) : null;
  [
    document.querySelector('header'),
    document.getElementById('account-panel'),
    document.querySelector('.worker-tabs'),
    document.getElementById('redDotToggleBtn'),
    wrapper,
    table.tHead
  ].filter(Boolean).forEach(node => resizeObserver?.observe(node));

  const mutationObserver = typeof MutationObserver === 'function' ? new MutationObserver(scheduleUpdate) : null;
  mutationObserver?.observe(table.tBodies[0], { childList: true, subtree: true });
  mutationObserver?.observe(table.tHead, { childList: true, subtree: true });
  mutationObserver?.observe(privateSchedule, { attributes: true, attributeFilter: ['hidden'] });
  mutationObserver?.observe(scheduleView, { attributes: true, attributeFilter: ['hidden'] });
  mutationObserver?.observe(document.body, { attributes: true, attributeFilter: ['class'] });

  window.addEventListener('resize', scheduleUpdate, { passive: true });
  window.addEventListener('orientationchange', scheduleUpdate, { passive: true });
  window.visualViewport?.addEventListener('resize', scheduleUpdate, { passive: true });
  window.visualViewport?.addEventListener('scroll', scheduleUpdate, { passive: true });
  media?.addEventListener?.('change', scheduleUpdate);
  document.fonts?.ready?.then(scheduleUpdate).catch(() => {});
  scheduleUpdate();

  return () => {
    if (frame) cancelAnimationFrame(frame);
    resizeObserver?.disconnect();
    mutationObserver?.disconnect();
    window.removeEventListener('resize', scheduleUpdate);
    window.removeEventListener('orientationchange', scheduleUpdate);
    window.visualViewport?.removeEventListener('resize', scheduleUpdate);
    window.visualViewport?.removeEventListener('scroll', scheduleUpdate);
    media?.removeEventListener?.('change', scheduleUpdate);
    clearFit();
  };
}
