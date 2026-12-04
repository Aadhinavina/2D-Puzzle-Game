window.Mechanics = (() => {
  const dirs = ['N','E','S','W'];
  function reflect(dir, mirrorType) {
    const maps = {
      '/': {N:'E',E:'N',S:'W',W:'S'},
      '\\': {N:'W',W:'N',S:'E',E:'S'}
    };
    return maps[mirrorType]?.[dir] || dir;
  }
  function segmentIntersectsRect(ax,ay,bx,by,r) {
    const steps=40;
    for(let i=0;i<=steps;i++){const t=i/steps,x=ax+(bx-ax)*t,y=ay+(by-ay)*t;if(x>r.x-r.w/2&&x<r.x+r.w/2&&y>r.y-r.h/2&&y<r.y+r.h/2)return true}return false;
  }
  function formatDir(dir){return {N:'North',E:'East',S:'South',W:'West'}[dir]||dir}
  function rotateMirror(type){return type==='/'?'\\':'/'}
  return {dirs,reflect,segmentIntersectsRect,formatDir,rotateMirror};
})();