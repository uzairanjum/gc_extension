// Opens the scraper as a floating popup window positioned at the top-right of the screen.
// The window stays in front even when Google Maps tab is active.

chrome.action.onClicked.addListener(async () => {
  const url = chrome.runtime.getURL('popup.html');

  // If already open — just focus it
  const allWindows = await chrome.windows.getAll({ populate: true });
  for (const win of allWindows) {
    if (win.tabs?.some(t => t.url?.startsWith(url.split('?')[0]))) {
      await chrome.windows.update(win.id!, { focused: true });
      return;
    }
  }

  // Get screen dimensions to place the window at the top-right corner
  const screen = await chrome.system?.display?.getInfo?.().catch(() => null);
  const screenWidth = (screen as any)?.[0]?.bounds?.width ?? 1440;

  await chrome.windows.create({
    url,
    type: 'popup',
    width: 720,
    height: 620,
    top: 0,
    left: screenWidth - 730, // top-right corner
    focused: true,
  });
});
