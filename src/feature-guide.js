const features = [
  ['分阶段查看结构', '切换五个阶段，依次查看立柱及柱脚、斜梁及支撑、檩条、水槽及天沟、组件。每阶段累计显示已有构件，并保留当前观察位置。'],
  ['对比两套模型', '切换 Three.js 与 Blender，比较网页交互模型和 Blender 独立建模导出的模型。两套模型均可查看五个阶段。'],
  ['旋转、缩放与平移', '电脑使用左键旋转、滚轮缩放、右键平移；手机使用单指旋转、双指捏合缩放及双指平移。'],
  ['快速定位视角', '使用整体、俯视、南视和西视双坡按钮切换观察方向；重复点击当前视角会保留手动调整后的观察位置。'],
  ['检查局部节点', '按当前阶段查看柱脚、屋脊、檩条交接、方管端面、水槽交接、天沟及组件局部，检查构件连接关系。'],
  ['点击构件查看信息', '点击模型构件，在场景下方查看尺寸及节点信息。组装动画播放期间暂不支持选取。'],
  ['控制所有标注', '通过「所有标注」统一显示或隐藏尺寸、构件名称、引线与方向文字；显示范围随阶段和当前视图变化。'],
  ['查看阴影效果', '通过「阴影效果」开启或关闭构件与地面的阴影，辅助观察结构层次。'],
  ['播放组装动画', 'Three.js 模式开启「组装动画」后，点击阶段按钮可观看该阶段新增构件分批落位。Blender 模式不提供组装动画。'],
  ['核对数量与尺寸', '桌面左侧显示当前阶段累计构件数量，页面底部提供结构与尺寸核对结果。模型为结构示意，不代替结构承载力验算。'],
];

const guide = document.querySelector('.feature-guide');
guide.insertAdjacentHTML('beforeend', `
  <section id="feature-guide-panel" class="guide-panel" aria-labelledby="guide-title" hidden>
    <div class="guide-heading"><div><span class="guide-eyebrow">SOLAR MODEL · GUIDE</span><h2 id="guide-title">功能清单</h2></div><button class="guide-close" type="button" aria-label="关闭功能清单">×</button></div>
    <p class="guide-intro">从整体到节点，查看阳光棚的结构与尺寸。</p>
    <dl class="guide-features">${features.map(([title, description], index) => `<div><dt><span>${String(index + 1).padStart(2, '0')}</span>${title}</dt><dd>${description}</dd></div>`).join('')}</dl>
    <div class="guide-qr"><img src="${import.meta.env.BASE_URL}mobile-access-qr.svg" width="112" height="112" alt="扫码访问阳光棚结构示意图手机版"/><div><h3>在手机上查看模型</h3><p>扫码打开，随时查看结构与节点。</p><a href="https://yotooapp.com/solar-model/">yotooapp.com/solar-model/</a></div></div>
  </section>`);

const trigger = guide.querySelector('.guide-trigger');
const panel = guide.querySelector('.guide-panel');
function setOpen(open, restoreFocus = false) {
  panel.hidden = !open;
  trigger.setAttribute('aria-expanded', String(open));
  if (restoreFocus) trigger.focus();
}
trigger.addEventListener('click', () => setOpen(panel.hidden));
guide.querySelector('.guide-close').addEventListener('click', () => setOpen(false, true));
document.addEventListener('pointerdown', event => {
  if (!guide.contains(event.target)) setOpen(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !panel.hidden) setOpen(false, true);
});
guide.addEventListener('focusout', event => {
  if (event.relatedTarget && !guide.contains(event.relatedTarget)) setOpen(false);
});
