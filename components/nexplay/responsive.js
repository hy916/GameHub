export function getNexplayLayout(width = 390, height = 844) {
  const shortest = Math.min(width, height);
  const isTablet = shortest >= 600;
  const isWideTablet = width >= 900;
  const shellMaxWidth = isTablet ? (isWideTablet ? 960 : 820) : 460;
  const appWidth = Math.min(width, shellMaxWidth);
  const contentPadding = isTablet ? (appWidth >= 900 ? 32 : 24) : 20;
  const gridColumns = appWidth >= 900 ? 4 : appWidth >= 680 ? 3 : 2;

  return {
    appWidth,
    contentPadding,
    gridColumns,
    isTablet,
    isWideTablet,
  };
}

export function getGridCardStyle(columns) {
  if (columns >= 4) return { width: "23.4%" };
  if (columns === 3) return { width: "31.6%" };
  return { width: "48.2%" };
}
