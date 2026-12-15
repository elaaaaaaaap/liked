/**
 * The "Add to Liked" button. It runs on the shop's page, in the person's own browser,
 * so it can read pages that block our server. It gathers the page's product details,
 * sends them to Liked and shows a small "Saved" note on the page. If the shop's
 * security rules stop it talking to Liked, it opens a small Liked window instead.
 */
const SOURCE = `(function(){
var O="__ORIGIN__",T="__TOKEN__",d=document;
var q=function(s){return Array.prototype.slice.call(d.querySelectorAll(s))};
var esc=function(v){return String(v).replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;")};
var h="<title>"+esc(d.title)+"</title>";
var b="",a=0;
q("img").forEach(function(i){var s=i.currentSrc||i.src,r=i.getBoundingClientRect(),z=r.width*r.height;if(s&&/^https?:/.test(s)&&z>a){a=z;b=s}});
if(b)h+='<meta name="liked:image" content="'+esc(b)+'">';
var pt=d.querySelector("#productTitle,#ebooksProductTitle");
if(pt&&pt.textContent.trim())h+='<meta name="liked:title" content="'+esc(pt.textContent.trim().slice(0,300))+'">';
var au=q("#bylineInfo .author a, #bylineInfo a.contributorNameID").map(function(e){return e.textContent.trim()}).filter(Boolean);
if(au.length)h+='<meta name="liked:author" content="'+esc(au.slice(0,3).join(", "))+'">';
var t=d.querySelector("h1");
if(t&&t.innerText)h+='<meta name="liked:h1" content="'+esc(t.innerText.trim().slice(0,300))+'">';
h+=q('meta[property],meta[name],meta[itemprop],link[rel="image_src"]').map(function(e){return e.outerHTML}).join("");
q('script[type="application/ld+json"]').forEach(function(e){var x=e.textContent||"";if(x.length<120000)h+='<script type="application/ld+json">'+x.replace(/<\\/script/gi,"<\\\\/script")+"</"+"script>"});
if(h.length>500000)h=h.slice(0,500000);
var p={token:T,url:location.href,html:h};
var old=d.getElementById("liked-toast");if(old)old.remove();
var host=d.createElement("div");host.id="liked-toast";
host.style.cssText="position:fixed;top:20px;right:20px;z-index:2147483647;";
var root=host.attachShadow?host.attachShadow({mode:"open"}):host;
var box=d.createElement("div");
box.style.cssText="display:flex;gap:14px;align-items:center;width:300px;padding:14px;background:#fff;color:#111;border:1px solid #ececec;box-shadow:0 10px 30px rgba(0,0,0,.12);font:300 13px/1.4 Helvetica Neue,Helvetica,Arial,sans-serif;";
var pic=d.createElement("div");pic.style.cssText="flex:none;width:56px;height:70px;background:#f6f5f3 center/cover no-repeat;";
var txt=d.createElement("div");txt.style.cssText="min-width:0;";
var l1=d.createElement("div");l1.style.cssText="font-size:10px;letter-spacing:.14em;text-transform:uppercase;color:#8a8a8a;";
var l2=d.createElement("div");l2.style.cssText="margin-top:4px;font:500 16px/1.25 Georgia,serif;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;";
txt.appendChild(l1);txt.appendChild(l2);box.appendChild(pic);box.appendChild(txt);root.appendChild(box);d.body.appendChild(host);
var say=function(a,b2,img){l1.textContent=a;l2.textContent=b2||"";if(img)pic.style.backgroundImage="url('"+String(img).replace(/'/g,"%27")+"')"};
var bye=function(ms){setTimeout(function(){host.remove()},ms)};
say("Liked.","Saving…",b);
var popup=function(){host.remove();var w=window.open(O+"/clip#"+encodeURIComponent(JSON.stringify({t:T,u:p.url,h:h})),"liked","width=440,height=620");if(!w)alert("Allow pop-ups on this site to use Add to Liked.")};
fetch(O+"/api/clip",{method:"POST",headers:{"Content-Type":"text/plain"},body:JSON.stringify(p)})
.then(function(r){return r.json().then(function(j){return{ok:r.ok,j:j}})})
.then(function(x){if(x.ok){say("Saved to Liked",x.j.title,x.j.image||b);bye(3000)}else{say("Not saved",x.j.error||"Something went wrong.");bye(6000)}},popup);
})();`;

export function bookmarkletHref(origin: string, token: string): string {
  const code = SOURCE.replace("__ORIGIN__", origin).replace("__TOKEN__", token).replace(/\n/g, "");
  return "javascript:" + encodeURIComponent(code);
}
