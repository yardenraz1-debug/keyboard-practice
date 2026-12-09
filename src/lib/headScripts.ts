// Scripts that run in <head> before the first paint (server-safe module: plain strings).
// The theme (src/lib/client/theme.ts) and the button see-through / transitions (src/lib/client/look.ts);
// keep the storage keys and values in step with those files.
export const THEME_SCRIPT = `(function(){try{var c=JSON.parse(localStorage.getItem("kp:theme")||'"pastel"');var t=c==="auto"?(matchMedia("(prefers-color-scheme: dark)").matches?"night":"pastel"):c;var ok={pastel:1,ivory:1,night:1,sage:1,lavender:1};document.documentElement.dataset.theme=ok[t]?t:"pastel";}catch(e){document.documentElement.dataset.theme="pastel";}})();`;
export const LOOK_SCRIPT = `(function(){try{var l=JSON.parse(localStorage.getItem("kp:look")||"{}");var d=document.documentElement;var g=Math.max(0,Math.min(60,Number(l.glass)||0));d.style.setProperty("--btn-fill",(100-g)+"%");if(g>0)d.dataset.glass="1";if(l.motion===false)d.dataset.motion="off";}catch(e){}})();`;
