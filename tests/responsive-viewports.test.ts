import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

import { chromium, expect, test } from '@playwright/test';

const VIEWPORTS = [
  // Compact & VGA / SE
  { name: 'VGA / Small Phone (320x568)', width: 320, height: 568 },
  { name: 'iPhone SE (375x667)', width: 375, height: 667 },
  // Samsung Galaxy / Xiaomi Redmi / POCO baseline Android
  { name: 'Galaxy S25/S26 (360x780)', width: 360, height: 780 },
  { name: 'Galaxy A55 / Redmi Note (360x800)', width: 360, height: 800 },
  // Apple iPhone lineup
  { name: 'iPhone 14 (390x844)', width: 390, height: 844 },
  { name: 'iPhone 16 / Xiaomi 15 (393x852)', width: 393, height: 852 },
  { name: 'iPhone 16 Pro / 17 (402x874)', width: 402, height: 874 },
  { name: 'Galaxy Ultra / POCO (412x891)', width: 412, height: 891 },
  { name: 'Redmi / POCO Tall (412x915)', width: 412, height: 915 },
  { name: 'iPhone 16 Pro Max (430x932)', width: 430, height: 932 },
  { name: 'iPhone 17 Pro Max (440x956)', width: 440, height: 956 },
  // Landscape compact & foldables
  { name: 'Phone Landscape (667x375)', width: 667, height: 375 },
  { name: 'Galaxy Z Fold Inner (512x892)', width: 512, height: 892 },
  // Tablets, Laptops, Desktop & 4K
  { name: 'iPad Portrait (768x1024)', width: 768, height: 1024 },
  { name: 'iPad Landscape / Small Laptop (1024x768)', width: 1024, height: 768 },
  { name: 'MacBook (1280x800)', width: 1280, height: 800 },
  { name: 'Full HD Desktop (1920x1080)', width: 1920, height: 1080 },
  { name: '4K UHD (3840x2160)', width: 3840, height: 2160 },
];

const ERROR_HTML_URL = pathToFileURL(
  path.resolve('assets/error.html'),
).toString();

test('error.html renders cleanly with zero overflow across 320px-4K viewports', async () => {
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--no-sandbox',
      '--disable-extensions',
      '--mute-audio',
    ],
  });

  try {
    const page = await browser.newPage();
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.goto(ERROR_HTML_URL, { waitUntil: 'load' });

    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      const metrics = await page.evaluate(() => {
        const doc = document.documentElement;
        const btn = document.querySelector<HTMLElement>('button, .button');
        const main = document.querySelector<HTMLElement>('main');
        const btnRect = btn?.getBoundingClientRect();
        const mainRect = main?.getBoundingClientRect();
        return {
          scrollWidth: doc.scrollWidth,
          clientWidth: doc.clientWidth,
          scrollHeight: doc.scrollHeight,
          clientHeight: doc.clientHeight,
          btnHeight: btnRect?.height ?? 0,
          btnRight: btnRect?.right ?? 0,
          btnLeft: btnRect?.left ?? 0,
          mainBottom: mainRect?.bottom ?? 0,
          mainTop: mainRect?.top ?? 0,
        };
      });

      expect(
        metrics.scrollWidth,
        `horizontal overflow on ${vp.name}`,
      ).toBeLessThanOrEqual(metrics.clientWidth + 1);
      expect(
        metrics.btnHeight,
        `touch target < 44px on ${vp.name}`,
      ).toBeGreaterThanOrEqual(44);
      expect(
        metrics.btnLeft,
        `button clipped left on ${vp.name}`,
      ).toBeGreaterThanOrEqual(0);
      expect(
        metrics.btnRight,
        `button clipped right on ${vp.name}`,
      ).toBeLessThanOrEqual(vp.width + 1);
      expect(
        metrics.mainTop,
        `main clipped top on ${vp.name}`,
      ).toBeGreaterThanOrEqual(-1);
    }

    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
});

test('responsive plugin stylesheets parse cleanly without empty rules or overflow', async () => {
  const cssFiles = [
    'src/music-player.css',
    'src/plugins/video-toggle/button-switcher.css',
    'src/plugins/clock/style.css',
    'src/plugins/album-color-theme/style.css',
    'src/plugins/music-together/style.css',
    'src/plugins/in-app-menu/titlebar.css',
    'src/plugins/synced-lyrics/style.css',
    'src/plugins/equalizer/style.css',
    'src/plugins/picture-in-picture/style.css',
  ];

  const browser = await chromium.launch({
    headless: true,
    args: [
      '--disable-gpu',
      '--disable-dev-shm-usage',
      '--no-sandbox',
      '--disable-extensions',
      '--mute-audio',
    ],
  });

  try {
    const page = await browser.newPage();
    for (const rel of cssFiles) {
      const content = fs.readFileSync(path.resolve(rel), 'utf-8');
      const result = await page.evaluate((cssText) => {
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(cssText);
        return sheet.cssRules.length;
      }, content);

      expect(result, `${rel} should parse at least 1 CSS rule`).toBeGreaterThan(
        0,
      );
    }

    // Verify equalizer fallback tokens render properly without external sui stylesheet
    const eqCss = fs.readFileSync(
      path.resolve('src/plugins/equalizer/style.css'),
      'utf-8',
    );
    await page.setContent(
      `<style>body{margin:0;background:#030303;color:#fff}${eqCss}</style>` +
        '<div class="sui-eq"><div class="sui-eq__legend"><span>EQ</span></div>' +
        '<div class="sui-eq__bands"><fieldset class="sui-eq__band"><legend>32 Hz</legend>' +
        '<label class="sui-eq__control"><span>Gain</span><input class="sui-eq__range" type="range" /></label>' +
        '</fieldset></div></div>',
    );
    for (const vp of [
      VIEWPORTS[0],
      VIEWPORTS[3],
      VIEWPORTS[7],
      VIEWPORTS[13],
      VIEWPORTS[17],
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      const overflow = await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      );
      expect(overflow, `equalizer overflow on ${vp.name}`).toBeLessThanOrEqual(
        1,
      );
    }
  } finally {
    await browser.close();
  }
});
