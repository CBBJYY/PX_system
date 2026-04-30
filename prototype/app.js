// ===== 全局守护：防止意外刷新 / 跳转白屏 =====
window.addEventListener('error', e => { console.error('[proto error]', e.message); });
// 任意 a[href="#"] 或空 href 一律拦截，避免 URL 变成 # 触发滚动/历史变化导致重新渲染
document.addEventListener('click', e => {
  const a = e.target.closest('a');
  if(a && (!a.getAttribute('href') || a.getAttribute('href') === '#')){
    e.preventDefault();
  }
}, true);
// 任意 form 默认禁止提交（原型无后端）
document.addEventListener('submit', e => e.preventDefault(), true);

// ===== 视图切换 =====
const navItems = document.querySelectorAll('.nav-item');
const views = document.querySelectorAll('.view');
const crumb = document.getElementById('crumbView');
const labelMap = {
  dashboard:'培训仪表盘', calendar:'培训日历', list:'培训列表',
  submit:'培训提报', detail:'培训详情', task:'我的任务（工时+问卷）',
  kb:'知识库', bot:'企微机器人', flow:'流程图'
};
let mermaidRendered = false;
async function renderMermaidOnce(){
  if(mermaidRendered) return;
  if(!window.mermaid){ return; }
  try{
    await window.mermaid.run({ querySelector:'.mermaid' });
    mermaidRendered = true;
    initFlowZoom();
  }catch(e){ console.warn('mermaid render fail', e); }
}

// ===== 流程图缩放控制 =====
const flowZoom = {}; // { flow1:1, flow2:1, flow3:1 }
function setZoom(stageId, scale){
  const stage = document.getElementById(stageId);
  if(!stage) return;
  const m = stage.querySelector('.mermaid');
  if(!m) return;
  scale = Math.max(0.4, Math.min(3, scale));
  flowZoom[stageId] = scale;
  m.style.transform = `scale(${scale})`;
  const label = document.getElementById('zoom-' + stageId);
  if(label) label.textContent = Math.round(scale*100) + '%';
}
function initFlowZoom(){
  document.querySelectorAll('.flow-tools[data-target]').forEach(tool=>{
    const id = tool.dataset.target;
    flowZoom[id] = 1;
    tool.querySelectorAll('.flow-btn').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        const act = btn.dataset.act;
        if(act==='in')   setZoom(id, (flowZoom[id]||1) + 0.2);
        else if(act==='out')   setZoom(id, (flowZoom[id]||1) - 0.2);
        else if(act==='reset') setZoom(id, 1);
        else if(act==='full')  openFlowFullscreen(id);
      });
    });
  });
  // Ctrl + 滚轮 缩放
  document.querySelectorAll('.flow-stage').forEach(stage=>{
    stage.addEventListener('wheel', e=>{
      if(!e.ctrlKey) return;
      e.preventDefault();
      const id = stage.id;
      const cur = flowZoom[id] || 1;
      setZoom(id, cur + (e.deltaY < 0 ? 0.1 : -0.1));
    }, { passive:false });
  });
}

// ===== 流程图全屏 Modal =====
let fmZoomVal = 1;
let fmBaseWidth = 800;
let fmBaseHeight = 600;
let fmCurrentSourceId = null;
function applyFmSize(){
  const svg = document.querySelector('#fmStage svg');
  if(!svg) return;
  const w = fmBaseWidth * fmZoomVal;
  svg.setAttribute('width', w);
  svg.removeAttribute('height');
  svg.style.width = w + 'px';
  svg.style.height = 'auto';
  svg.style.maxWidth = 'none';
  const lbl = document.getElementById('fmZoom');
  if(lbl) lbl.textContent = Math.round(fmZoomVal*100) + '%';
}
function setFmZoom(scale){
  fmZoomVal = Math.max(0.3, Math.min(8, scale));
  applyFmSize();
}
function openFlowFullscreen(sourceId){
  const src = document.getElementById(sourceId);
  if(!src) return;
  const srcSvg = src.querySelector('svg');
  if(!srcSvg) return;
  const stage = document.getElementById('fmStage');
  stage.innerHTML = '';
  const wrap = document.createElement('div');
  wrap.className = 'mermaid';
  wrap.style.transform = 'none';
  const clone = srcSvg.cloneNode(true);
  // 还原全部样式约束
  clone.style.maxWidth = 'none';
  wrap.appendChild(clone);
  stage.appendChild(wrap);

  // 计算 SVG 100% 基准宽度：优先使用 viewBox
  const vb = clone.viewBox && clone.viewBox.baseVal;
  if(vb && vb.width){
    fmBaseWidth = vb.width;
    fmBaseHeight = vb.height || 600;
  }else{
    const r = srcSvg.getBoundingClientRect();
    fmBaseWidth = r.width || 800;
    fmBaseHeight = r.height || 600;
  }

  fmCurrentSourceId = sourceId;
  document.getElementById('flowModalTitle').textContent =
    src.closest('.panel')?.querySelector('h3')?.textContent || '流程图';
  document.getElementById('flowModal').hidden = false;
  // 宽横流程默认适应高度（更清晰）；竖向流程默认适应宽度
  setTimeout(()=>{
    if(fmBaseWidth / fmBaseHeight > 1.5) fitFmHeight();
    else fitFmWidth();
  }, 30);
}
function closeFlowFullscreen(){
  document.getElementById('flowModal').hidden = true;
  document.getElementById('fmStage').innerHTML = '';
}
function fitFmWidth(){
  const stage = document.getElementById('fmStage');
  const sw = stage.clientWidth - 48;
  if(fmBaseWidth > 0 && sw > 0) setFmZoom(sw / fmBaseWidth);
}
function fitFmHeight(){
  const stage = document.getElementById('fmStage');
  const sh = stage.clientHeight - 48;
  if(fmBaseHeight > 0 && sh > 0) setFmZoom(sh / fmBaseHeight);
}
// 全屏控制按钮 + 拖拽平移
(function bindFlowModal(){
  const $ = id => document.getElementById(id);
  $('fmIn')?.addEventListener('click', ()=> setFmZoom(fmZoomVal + 0.2));
  $('fmOut')?.addEventListener('click', ()=> setFmZoom(fmZoomVal - 0.2));
  $('fmReset')?.addEventListener('click', ()=> setFmZoom(1));
  $('fmFit')?.addEventListener('click', fitFmWidth);
  $('fmFitH')?.addEventListener('click', fitFmHeight);
  $('fmClose')?.addEventListener('click', closeFlowFullscreen);
  document.addEventListener('keydown', e=>{
    const modal = document.getElementById('flowModal');
    if(modal.hidden) return;
    if(e.key === 'Escape') closeFlowFullscreen();
    else if(e.key === '+' || e.key === '=') setFmZoom(fmZoomVal + 0.2);
    else if(e.key === '-' || e.key === '_') setFmZoom(fmZoomVal - 0.2);
    else if(e.key === '0') setFmZoom(1);
  });
  // Ctrl + 滚轮缩放
  const stage = $('fmStage');
  stage?.addEventListener('wheel', e=>{
    if(!e.ctrlKey) return;
    e.preventDefault();
    setFmZoom(fmZoomVal + (e.deltaY < 0 ? 0.1 : -0.1));
  }, { passive:false });
  // 拖拽平移
  let dragging=false, sx=0, sy=0, sl=0, st=0;
  stage?.addEventListener('mousedown', e=>{
    dragging = true; sx = e.clientX; sy = e.clientY;
    sl = stage.scrollLeft; st = stage.scrollTop;
  });
  window.addEventListener('mousemove', e=>{
    if(!dragging) return;
    stage.scrollLeft = sl - (e.clientX - sx);
    stage.scrollTop  = st - (e.clientY - sy);
  });
  window.addEventListener('mouseup', ()=> dragging=false);
})();
function switchView(name){
  navItems.forEach(n=>n.classList.toggle('active', n.dataset.view===name));
  views.forEach(v=>v.classList.toggle('active', v.id==='view-'+name));
  if(crumb) crumb.textContent = labelMap[name] || '';
  if(name==='flow') renderMermaidOnce();
  window.scrollTo({top:0,behavior:'smooth'});
}
navItems.forEach(n=>n.addEventListener('click',e=>{e.preventDefault();switchView(n.dataset.view)}));

// 新建按钮 → 跳转提报
const newBtn = document.getElementById('newBtn');
if(newBtn) newBtn.addEventListener('click',()=>switchView('submit'));

// ===== 详情页 Tabs =====
document.querySelectorAll('.tab').forEach(t=>{
  t.addEventListener('click',()=>{
    document.querySelectorAll('.tab').forEach(x=>x.classList.remove('active'));
    document.querySelectorAll('.tab-pane').forEach(x=>x.classList.remove('active'));
    t.classList.add('active');
    document.getElementById(t.dataset.tab).classList.add('active');
  });
});

// ===== 评分星星 =====
document.querySelectorAll('.rate').forEach(rate=>{
  const stars = rate.querySelectorAll('span');
  stars.forEach((s,i)=>{
    s.addEventListener('click',()=>{
      stars.forEach((x,j)=>x.classList.toggle('on', j<=i));
    });
  });
});

// ===== 日历渲染 =====
(function renderCalendar(){
  const cal = document.getElementById('calendar');
  if(!cal) return;
  const heads = ['日','一','二','三','四','五','六'];
  heads.forEach(h=>{
    const c = document.createElement('div');
    c.className='cal-cell head'; c.textContent = h; cal.appendChild(c);
  });
  // 2026年4月：1日是周三，共30天
  const firstDay = 3; // 周三
  const daysInMonth = 30;
  // 类型代号: t1=场景美术 t2=模型 t3=特效 t4=管理/流程/规范 t5=开发 t6=工具使用 t7=设计 t8=经验分享 tx=已取消
  const TYPE_NAME = { t1:'场景美术', t2:'模型', t3:'特效', t4:'管理/流程/规范', t5:'开发', t6:'工具使用', t7:'设计', t8:'经验分享', tx:'已取消' };
  const events = {
    5:  [{t:'OKR 复盘工作坊', c:'t4', time:'10:00-11:30', host:'讲师 B', dept:'项目管理', dur:'1.5h', loc:'A 区 301', aud:'部门 Leader', status:'已发布', desc:'结合 Q1 数据复盘 OKR 设定与对齐流程，分享典型坑点与改进。'}],
    8:  [{t:'代码评审实践', c:'t5', time:'14:00-15:30', host:'讲师 E', dept:'项目交付', dur:'1.5h', loc:'线上 · 内部会议', aud:'研发全员', status:'已发布', desc:'CR 标准 + 常见反例 + 工具链使用。'}],
    10: [{t:'高品质场景灯光', c:'t1', time:'15:00-16:30', host:'讲师 F', dept:'技术&美术', dur:'1.5h', loc:'B 区 大会议室', aud:'美术全员', status:'已确认', desc:'室内/室外灯光 BAKE 与实时光对比、参考库梳理。'}],
    12: [{t:'故障排查实战', c:'t5', time:'14:00-15:30', host:'讲师 A', dept:'项目交付', dur:'1.5h', loc:'线上 · 内部会议', aud:'研发全员', status:'已完成', desc:'生产事故排查思路、监控告警与回滚最佳实践。'}],
    15: [{t:'安全规范月度宣导', c:'t4', time:'11:00-11:45', host:'安全官', dept:'综合', dur:'0.75h', loc:'线上', aud:'全员', status:'已确认', desc:'本月红线案例与合规要点。'}],
    17: [{t:'特效粒子工坊', c:'t3', time:'14:00-16:00', host:'讲师 G', dept:'技术&美术', dur:'2h', loc:'B 区 大会议室', aud:'美术全员', status:'已确认', desc:'粒子系统、Shader 节点与性能基线。'}],
    20: [{t:'设计思维工作坊', c:'tx', time:'09:30-11:30', host:'讲师 D', dept:'产品', dur:'2h', loc:'B 区 大会议室', aud:'产品+设计', status:'已取消', desc:'已取消，待重新排期。'}],
    22: [{t:'Blender 建模技巧', c:'t2', time:'15:00-16:30', host:'讲师 H', dept:'资产制作', dur:'1.5h', loc:'A 区 301', aud:'美术全员', status:'已发布', desc:'高低模流程、UV 与 Bake 实操。'}],
    24: [{t:'UI 设计规范', c:'t7', time:'10:00-11:30', host:'讲师 I', dept:'产品', dur:'1.5h', loc:'线上', aud:'产品+设计', status:'已确认', desc:'设计系统、组件库治理与审计。'}],
    27: [{t:'团队协作经验分享', c:'t8', time:'16:00-17:00', host:'讲师 J', dept:'综合', dur:'1h', loc:'A 区 301', aud:'全员', status:'已发布', desc:'跨部门项目协作的踩坑与心得。'}],
    30: [{t:'Electron 桌面应用上手', c:'t6', time:'14:00-15:30', host:'讲师 A', dept:'项目交付', dur:'1.5h', loc:'线上', aud:'研发全员', status:'已确认', desc:'Electron 项目脚手架、打包与签名。'}]
  };
  // 上月填充
  for(let i=0;i<firstDay;i++){
    const c = document.createElement('div');
    c.className='cal-cell muted'; c.innerHTML = `<div class="cal-day">${30-firstDay+i+1}</div>`;
    cal.appendChild(c);
  }
  for(let d=1; d<=daysInMonth; d++){
    const cell = document.createElement('div');
    cell.className='cal-cell';
    const dayDiv = document.createElement('div');
    dayDiv.className='cal-day'; dayDiv.textContent = d;
    cell.appendChild(dayDiv);
    if(events[d]){
      events[d].forEach(e=>{
        const ev = document.createElement('div');
        ev.className = 'cal-event ' + e.c;
        ev.textContent = e.t;
        ev.title = `${e.t} · ${TYPE_NAME[e.c]||''}`;
        ev.addEventListener('click', ()=> openEventModal({...e, day:d}));
        cell.appendChild(ev);
      });
    }
    cal.appendChild(cell);
  }
  // 下月填充至 7 行
  const total = firstDay + daysInMonth;
  const rest = (7 - total % 7) % 7;
  for(let i=1;i<=rest;i++){
    const c = document.createElement('div');
    c.className='cal-cell muted'; c.innerHTML = `<div class="cal-day">${i}</div>`;
    cal.appendChild(c);
  }

  // ===== Modal 控制 =====
  const TYPE_NAME_MAP = TYPE_NAME;
  const modal = document.getElementById('eventModal');
  const $ = id => document.getElementById(id);
  function openEventModal(e){
    if(!modal) return;
    $('emType').className = 'tag ' + e.c;
    $('emType').textContent = TYPE_NAME_MAP[e.c] || '类型';
    const statusMap = { '已完成':'done','已发布':'pub','已确认':'confirm','已取消':'cancel','待确认':'wait' };
    $('emStatus').className = 'badge ' + (statusMap[e.status] || 'confirm');
    $('emStatus').textContent = e.status || '已确认';
    $('emTitle').textContent = '《' + e.t + '》';
    $('emMeta').textContent = `主讲人 ${e.host} · ${e.dept} · 2026-04-${String(e.day).padStart(2,'0')} ${e.time}`;
    $('emTime').textContent = `2026-04-${String(e.day).padStart(2,'0')} ${e.time}`;
    $('emLoc').textContent = e.loc;
    $('emHost').textContent = e.host;
    $('emDept').textContent = e.dept;
    $('emDur').textContent = e.dur;
    $('emAud').textContent = e.aud;
    $('emDesc').textContent = e.desc || '';
    modal.hidden = false;
  }
  function closeModal(){ modal.hidden = true; }
  $('eventModalClose')?.addEventListener('click', closeModal);
  modal?.addEventListener('click', e=>{ if(e.target === modal) closeModal(); });
  document.addEventListener('keydown', e=>{ if(e.key==='Escape' && !modal.hidden) closeModal(); });
  $('emDetail')?.addEventListener('click', ()=>{ closeModal(); switchView('detail'); });
  $('emKB')?.addEventListener('click', ()=>{ closeModal(); switchView('kb'); });
})();

// ===== 排行榜列表渲染（脱敏：使用代号） =====
function renderRank(containerId, items){
  const el = document.getElementById(containerId);
  if(!el) return;
  const max = Math.max(...items.map(i=>i.v));
  el.innerHTML = items.map((it,idx)=>{
    const top = idx<3 ? 'top'+(idx+1) : '';
    const pct = Math.round(it.v/max*100);
    return `<div class="rank-row ${top}">
      <span class="rank-no">${idx+1}</span>
      <div class="rank-mid">
        <a class="rank-name" title="${it.n}">${it.n}</a>
        <div class="rank-bar"><i style="width:${pct}%"></i></div>
      </div>
      <span class="rank-val">${it.v}</span>
    </div>`;
  }).join('');
}
// 个人排行（脱敏代号）
renderRank('rankPerson',[
  {n:'讲师 A', v:3},{n:'讲师 B', v:3},{n:'讲师 C', v:2},{n:'讲师 D', v:2},
  {n:'讲师 E', v:2},{n:'讲师 F', v:2},{n:'讲师 G', v:2},{n:'讲师 H', v:2}
]);
// 四级组织
renderRank('rankOrg4',[
  {n:'资产制作', v:6},{n:'项目经理', v:6},{n:'技术&美术', v:5},
  {n:'项目场景D', v:4},{n:'项目测试', v:4},{n:'Web端', v:3},
  {n:'项目开发', v:3},{n:'DTA资产组', v:2}
]);
// 三级组织
renderRank('rankOrg3',[
  {n:'项目交付', v:21},{n:'项目管理', v:10},{n:'DTA资产', v:9},{n:'项目技术', v:5}
]);

// ===== 图表 =====
function makeChart(id, type, data, opts={}){
  const el = document.getElementById(id);
  if(!el) return;
  return new Chart(el, {
    type, data,
    options: Object.assign({
      responsive:true,
      maintainAspectRatio:false,
      animation:false,
      resizeDelay:200,
      plugins:{ legend:{ position:'right', labels:{ font:{size:11}, boxWidth:12, padding:8 } } }
    }, opts)
  });
}

// 类型分布
makeChart('chartType','doughnut',{
  labels:['模型','场景美术','工具使用','管理/流程/规范','开发','设计','特效','经验分享'],
  datasets:[{data:[6,3,3,3,2,2,1,1],
    backgroundColor:['#3b82f6','#22d3ee','#06b6d4','#f59e0b','#10b981','#ec4899','#a855f7','#84cc16'], borderWidth:2, borderColor:'#fff'}]
});

// 受众分布
makeChart('chartAud','pie',{
  labels:['美术全员','DTA全员','工程与交付全员','模型供应商','项目经理','测试部门人员','场景制作人员','Builder项目经理','Builder全员','美术销售&研发团队','51CMP使用相关人员','美术实习生全员','销售团队+二开供应商','外包二开供应商'],
  datasets:[{data:[4,4,2,2,1,1,1,1,1,1,1,1,1,1],
    backgroundColor:['#1e40af','#3b82f6','#60a5fa','#f59e0b','#fb923c','#a855f7','#8b5cf6','#06b6d4','#22d3ee','#10b981','#34d399','#84cc16','#ef4444','#ec4899'],
    borderWidth:2, borderColor:'#fff'}]
});
