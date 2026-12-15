/**
 * The "Add to Liked" button. It runs on the shop's page, in the person's own browser,
 * so it can read pages that block our server. It gathers the page's product details
 * and opens a small Liked window that saves them.
 */
const SOURCE = `(function(){
var O="__ORIGIN__",T="__TOKEN__",d=document;
var q=function(s){return Array.prototype.slice.call(d.querySelectorAll(s))};
var esc=function(v){return String(v).replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;")};
var h="<title>"+esc(d.title)+"</title>";
var b="",a=0;
q("img").forEach(function(i){var s=i.currentSrc||i.src,r=i.getBoundingClientRect(),z=r.width*r.height;if(s&&/^https?:/.test(s)&&z>a){a=z;b=s}});
if(b)h+='<meta name="liked:image" content="'+esc(b)+'">';
var t=d.querySelector("h1");
if(t&&t.innerText)h+='<meta name="liked:h1" content="'+esc(t.innerText.trim().slice(0,300))+'">';
h+=q('meta[property],meta[name],meta[itemprop],link[rel="image_src"]').map(function(e){return e.outerHTML}).join("");
q('script[type="application/ld+json"]').forEach(function(e){var x=e.textContent||"";if(x.length<120000)h+='<script type="application/ld+json">'+x.replace(/<\\/script/gi,"<\\\\/script")+"</"+"script>"});
if(h.length>500000)h=h.slice(0,500000);
var w=window.open(O+"/clip#"+encodeURIComponent(JSON.stringify({t:T,u:location.href,h:h})),"liked","width=440,height=620");
if(!w)alert("Allow pop-ups on this site to use Add to Liked.");
})();`;

export function bookmarkletHref(origin: string, token: string): string {
  const code = SOURCE.replace("__ORIGIN__", origin).replace("__TOKEN__", token).replace(/\n/g, "");
  return "javascript:" + encodeURIComponent(code);
}
