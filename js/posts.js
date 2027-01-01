/* =========================================================
   Person page posts, likes, comments, and reports (lazy-loaded)
   ========================================================= */
window.Posts=window.Posts||(function(){
  function showPage(code){
    var box=$('ppPosts');if(!box)return;
    if(isOffline()){box.innerHTML='<div class="pp-empty">تظهر المنشورات عندما يعود الإنترنت.</div>';return}
    box.innerHTML='';
  }
  function openComposer(){}
  function reset(){
    var box=$('ppPosts');if(box)box.innerHTML='';
  }
  return {showPage:showPage,openComposer:openComposer,reset:reset};
})();
