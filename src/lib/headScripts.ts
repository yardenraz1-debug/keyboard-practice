// Scripts that run in <head> before the first paint (server-safe module: plain strings).
// The theme (src/lib/client/theme.ts) and the button see-through / transitions (src/lib/client/look.ts);
// keep the storage keys and values in step with those files.
export const THEME_SCRIPT = `(function(){try{var c=JSON.parse(localStorage.getItem("kp:theme")||'"pastel"');var t=c==="auto"?(matchMedia("(prefers-color-scheme: dark)").matches?"night":"pastel"):c;var ok={pastel:1,ivory:1,night:1,sage:1,lavender:1};document.documentElement.dataset.theme=ok[t]?t:"pastel";}catch(e){document.documentElement.dataset.theme="pastel";}})();`;
export const LOOK_SCRIPT = `(function(){try{var l=JSON.parse(localStorage.getItem("kp:look")||"{}");var d=document.documentElement;var g=Math.max(0,Math.min(60,Number(l.glass)||0));var s=l.style==="liquid"||l.style==="clear"||l.style==="solid"?l.style:(g>0?"clear":"solid");var f=100-g;d.style.setProperty("--btn-fill",(s==="clear"?f:100)+"%");d.style.setProperty("--glass-fill",f+"%");d.style.setProperty("--glass-strong",Math.min(100,f+20)+"%");if(s!=="solid")d.dataset.style=s;d.dataset.motion=l.motion===false?"off":"on";}catch(e){}})();`;

// The phone's back button (and the browser's): React finishes a history step that happens inside the
// "popstate" event at once, without a screen transition, so it would just jump. This listener runs before
// Next's (it is added before the app starts), marks the step as "back" (globals.css slides the screens the
// back way) and hands the same event to Next a moment later, where it gets the transition. The mark is
// cleared on the next tap. The app puts each screen's scroll back itself (scrollMemory.ts), so the browser's
// own scroll restoring is off.
export const BACK_SCRIPT = `(function(){var d=document.documentElement,passing=false;try{history.scrollRestoration="manual";}catch(x){}addEventListener("popstate",function(e){if(passing||d.dataset.motion==="off"||!document.startViewTransition)return;e.stopImmediatePropagation();d.dataset.navdir="back";var st=e.state;setTimeout(function(){passing=true;try{dispatchEvent(new PopStateEvent("popstate",{state:st}));}finally{passing=false;}},0);},true);addEventListener("pointerdown",function(){delete d.dataset.navdir;},true);})();`;
