// Регрессия responsive: скриншоты всех экранов двух сценариев (buyer /
// companyAdmin) на пяти вьюпортах — L (1440x900), L-short (1440x700),
// M (1024x768 и 801x900), S (390x844). Правила — RESPONSIVE.md.
//
// Файл — функция (page) => результат; запускается через playwright
// browser_run_code_unsafe с filename. Перед прогоном: mkdir -p /tmp/opencode/<tag>.
// Меняй tag под прогон (before/after/...).
async (page, tag = 'after') => {
  const SIZES = [
    ['1440x900', 1440, 900],
    ['1440x700', 1440, 700],
    ['1024x768', 1024, 768],
    ['801x900', 801, 900],
    ['390x844', 390, 844]
  ];
  const out = [];
  for (const scenario of ['buyer', 'companyAdmin']) {
    await page.goto('http://localhost:4300/#' + scenario, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(
      () => document.querySelector('bz-screen') !== null,
      null,
      { timeout: 15000 }
    );
    await page.waitForTimeout(900);
    for (const [label, w, h] of SIZES) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(800);
      const names = await page.evaluate(() => {
        const demo = document.querySelector('.demo');
        const demoH = demo && demo.offsetHeight ? demo.offsetHeight : 0;
        return [...document.querySelectorAll('bz-cover, .screen')].map((el, i) => ({
          i,
          name: el.tagName === 'BZ-COVER' ? 'cover' : el.getAttribute('data-screen') || 'screen' + i,
          y: el.getBoundingClientRect().top + window.scrollY - demoH
        }));
      });
      for (const n of names) {
        await page.evaluate((y) => window.scrollTo(0, Math.max(0, y)), n.y);
        await page.waitForTimeout(700);
        const path = `/tmp/opencode/${tag}/${scenario}-${label}-${n.name}.png`;
        await page.screenshot({ path });
        out.push(path);
      }
    }
  }
  return { count: out.length, last: out[out.length - 1] }
}
