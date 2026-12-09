// The name a card and the screen it opens share, so the card can grow into the screen (and the screen
// shrink back into the card on "back"): one name per path.
export const zoomName = (path: string) => "z" + path.split("?")[0].replace(/[^a-zA-Z0-9_-]/g, "_");
