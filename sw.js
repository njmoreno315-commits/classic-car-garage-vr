/* Classic Car Garage VR: lets the game open without internet.
   - The game page always comes from the network when there is one, so a new
     version shows on the next start. The saved copy is used only when the
     network fails, or has not answered after 3 seconds.
   - Icons and the manifest come from the saved copy and refresh behind it.
   - It never reloads the page and never takes over a running game: a new
     sw.js waits until the game is closed.
   - It only touches its own caches. Progress is in localStorage, which a
     service worker cannot even reach.
   Change VERSION only when this file changes, not for each game update. */
"use strict";
var VERSION="v1";
var SCOPE=new URL("./",self.location.href).href;
/* Other projects can live on the same site, and all of them share one cache
   list, so our cache names carry our own folder. */
var PREFIX="classic-car-garage-vr|"+SCOPE+"|";
var CACHE=PREFIX+VERSION;
var WAIT_MS=3000;
var ASSETS=["manifest.webmanifest","icons/icon-192.png","icons/icon-512.png","icons/icon-maskable-512.png"]
  .map(function(p){ return SCOPE+p; });

/* one saved copy per page, whatever is after the "?" */
function keyFor(href){
  var u=new URL(href); u.search=""; u.hash="";
  return u.href===SCOPE+"index.html"?SCOPE:u.href;
}
function canSave(r){ return r&&r.ok&&r.status===200&&r.type==="basic"&&!r.redirected; }
function save(key,response){
  return caches.open(CACHE).then(function(c){ return c.put(key,response); });
}
function saved(key){
  return caches.open(CACHE).then(function(c){ return c.match(key); }).catch(function(){});
}
function download(key){
  return fetch(key,{cache:"reload"}).then(function(r){
    if(!canSave(r))throw new Error("could not save "+key+" ("+r.status+")");
    return save(key,r);
  });
}

self.addEventListener("install",function(e){
  /* the game itself must be saved; the small files may fail and come later */
  e.waitUntil(download(SCOPE).then(function(){
    return Promise.all(ASSETS.map(function(k){ return download(k).catch(function(){}); }));
  }));
});

self.addEventListener("activate",function(e){
  e.waitUntil(caches.keys().then(function(names){
    return Promise.all(names.filter(function(n){ return n.indexOf(PREFIX)===0&&n!==CACHE; })
      .map(function(n){ return caches.delete(n); }));
  }));
});

function pageFirstFromNetwork(e,key){
  /* "no-cache" asks the site if the page changed, so the browser's own cache cannot hide an update */
  var network=fetch(e.request,{cache:"no-cache"});
  /* a slow answer still gets saved for the next start */
  e.waitUntil(network.then(function(r){ if(canSave(r))return save(key,r.clone()); }).catch(function(){}));
  var timer, slow=new Promise(function(done){ timer=setTimeout(done,WAIT_MS); });
  return Promise.race([network,slow]).then(function(r){
    clearTimeout(timer);
    if(r&&r.status<500)return r;
    return saved(key).then(function(copy){ return copy||r||network; });
  },function(err){
    clearTimeout(timer);
    return saved(key).then(function(copy){ if(copy)return copy; throw err; });
  });
}

function savedFirst(e,key){
  var fresh=fetch(e.request).then(function(r){
    if(!canSave(r))return r;
    return save(key,r.clone()).catch(function(){}).then(function(){ return r; });
  });
  e.waitUntil(fresh.catch(function(){}));
  return saved(key).then(function(copy){ return copy||fresh; });
}

self.addEventListener("fetch",function(e){
  var req=e.request;
  if(req.method!=="GET"||new URL(req.url).origin!==self.location.origin)return;
  var key=keyFor(req.url);
  if(req.mode==="navigate"){ if(key===SCOPE)e.respondWith(pageFirstFromNetwork(e,key)); }
  else if(ASSETS.indexOf(key)>=0)e.respondWith(savedFirst(e,key));
});
