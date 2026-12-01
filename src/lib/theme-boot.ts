/** Runs before first paint (inlined in <head>) so dark mode doesn't flash white. */
export const THEME_BOOT = `try{var t=localStorage.getItem("chordbook.theme");if(t==="light"||t==="dark"){var e=document.documentElement;e.dataset.theme=t;e.dataset.themeOwner="app"}}catch(e){}`;
