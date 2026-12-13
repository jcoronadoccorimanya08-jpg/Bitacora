import { expect, test, type Page } from '@playwright/test';

// Sábado 7 de noviembre de 2026, 21:00 en La Paz.
const SATURDAY_NIGHT = new Date('2026-11-07T21:00:00-04:00');
const PATTERN = [1, 2, 3, 6, 9];

async function draw(page: Page, dots: number[]) {
  const centers = [];
  for (const d of dots) {
    const box = await page.locator(`[data-dot="${d}"]`).first().boundingBox();
    if (!box) throw new Error(`sin punto ${d}`);
    centers.push({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
  }
  await page.mouse.move(centers[0]!.x, centers[0]!.y);
  await page.mouse.down();
  for (const c of centers.slice(1)) await page.mouse.move(c.x, c.y, { steps: 6 });
  await page.mouse.up();
}

async function createPattern(page: Page) {
  await expect(page.getByRole('heading', { name: 'Crea tu patrón' })).toBeVisible();
  await draw(page, PATTERN);
  await expect(page.getByRole('heading', { name: 'Repite tu patrón' })).toBeVisible();
  await draw(page, PATTERN);
}

async function setupManual(page: Page, start: 'Hoy' | 'Mañana' = 'Hoy') {
  await page.clock.install({ time: SATURDAY_NIGHT });
  await page.goto('./');
  await page.getByRole('button', { name: 'Configurar a mano' }).click();
  await page.getByRole('button', { name: '+ Procrastinación' }).click();
  await page.getByRole('button', { name: '+ Cigarro' }).click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await expect(page.getByRole('heading', { name: '¿Cuándo empiezas?' })).toBeVisible();
  await page.getByRole('button', { name: new RegExp(`^${start}`) }).click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await createPattern(page);
  await expect(page.getByRole('heading', { name: start === 'Hoy' ? 'Día 1 de 90' : 'Tu ciclo está por empezar' })).toBeVisible();
}

async function markClean(page: Page) {
  await page.getByRole('article', { name: 'Procrastinación' }).getByRole('button', { name: 'Cumplí' }).click();
  await page.getByRole('article', { name: 'Cigarro' }).getByRole('button', { name: 'Limpio' }).click();
}

const nav = (page: Page, name: string) => page.locator('nav.nav').getByRole('button', { name }).click();

test('configura con patrón, marca un día limpio y lo protege (sin dinero)', async ({ page }) => {
  await setupManual(page);
  await markClean(page);
  await expect(page.getByRole('status').filter({ hasText: '¡Día limpio!' })).toBeVisible();
  await expect(page.getByLabel('Racha').locator('.big')).toHaveText('1');
  await expect(page.getByText(/Bs\s?\d/)).toHaveCount(0);

  // Al recargar pide el patrón; uno incorrecto no abre
  await page.reload();
  await expect(page.getByText('Dibuja tu patrón')).toBeVisible();
  await draw(page, [1, 4, 7, 8]);
  await expect(page.getByRole('alert')).toHaveText('Patrón incorrecto.');
  await draw(page, PATTERN);
  await expect(page.getByRole('heading', { name: 'Día 1 de 90' })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Cigarro' }).getByRole('button', { name: 'Limpio' })).toHaveAttribute('aria-pressed', 'true');

  // Todo queda cifrado: los nombres no aparecen en el almacenamiento
  const raw = await page.evaluate(() => localStorage.getItem('bitacora.vault2') ?? '');
  expect(raw.length).toBeGreaterThan(100);
  expect(raw).not.toContain('Procrastinación');
  expect(raw).not.toContain('Cigarro');
});

test('2.12: sin ánimo ni pestaña Premios; las insignias están en Análisis', async ({ page }) => {
  await setupManual(page);
  await expect(page.getByRole('group', { name: 'Tu ánimo' })).toHaveCount(0);
  await expect(page.locator('nav.nav').getByRole('button', { name: 'Premios' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Tu meta' })).toHaveCount(0);
  await nav(page, 'Análisis');
  await expect(page.getByRole('region', { name: 'Tu ánimo' })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Insignias' })).toContainText('0 de 6');
  await expect(page.getByRole('region', { name: 'Insignias' })).toContainText('Leyenda');
  await nav(page, 'Ajustes');
  await expect(page.getByText('Desde la 2.12 los premios, el gran premio y el ánimo del día viven solo en Val Q.')).toBeVisible();
});

test('una caída muestra los disparadores y avisa sin juzgar', async ({ page }) => {
  await setupManual(page);
  const cig = page.getByRole('article', { name: 'Cigarro' });
  await cig.getByRole('button', { name: 'Caí' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Anotado. ¿Qué lo disparó?' })).toBeVisible();
  await cig.getByRole('button', { name: 'Estrés' }).click();
  await expect(cig.getByRole('button', { name: 'Estrés' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByText('Hoy hubo una caída. Mañana es un día nuevo.')).toBeVisible();

  await nav(page, 'Análisis');
  await expect(page.getByText('Lo que más te disparó: Estrés (1).')).toBeVisible();
  await expect(page.getByRole('img', { name: /Tu porcentaje diario/ })).toBeVisible();
});

test('SOS: qué lo disparó, tu plan, respira 10 minutos y cuenta el antojo', async ({ page }) => {
  await setupManual(page);
  await page.getByRole('button', { name: /^SOS/ }).click();
  const dlg = page.getByRole('dialog', { name: 'SOS' });
  await expect(dlg).toContainText('¿Qué lo disparó?');
  await dlg.getByRole('button', { name: 'Estrés' }).click();
  await dlg.getByLabel(/Tu plan para la próxima/).fill('salgo a caminar 10 minutos');
  await dlg.getByRole('button', { name: /^Seguir/ }).click();
  await expect(dlg).toContainText('Tu plan');
  await expect(dlg).toContainText('salgo a caminar 10 minutos');
  // El reloj ya corre: puede verse 10:00 o 9:5x según cuánto tarde la prueba.
  await expect(dlg).toContainText(/10:00|9:5\d/);
  await expect(dlg).toContainText('«Dos minutos. Solo empiezo.»');
  // 2.12: ves tu racha y tu próxima meta, no premios.
  await expect(dlg).toContainText('Estás construyendo esto');
  await expect(dlg).toContainText('Hoy empieza tu racha');
  await expect(dlg).toContainText('Tu meta: 3 días · te faltan 3');
  await expect(dlg).not.toContainText('premio');
  await dlg.getByRole('button', { name: 'Cigarro' }).click();
  await expect(dlg).toContainText('«No fumo.»');
  await page.clock.runFor(10 * 60_000);
  await expect(dlg).toContainText('¡Pasó!');
  await dlg.getByRole('button', { name: 'Lo pasé' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Lo pasaste' })).toBeVisible();
  // El mapa de disparadores suma el SOS y muestra tu plan.
  await nav(page, 'Análisis');
  await expect(page.getByText('SOS: 1 de 1 pasados')).toBeVisible();
  await expect(page.getByText('Tu plan: si estrés, salgo a caminar 10 minutos')).toBeVisible();
});

test('al caer puedes escribir qué pasó (y se guarda)', async ({ page }) => {
  await setupManual(page);
  const habit = page.getByRole('article').first();
  await habit.locator('.choice-btn.fail').click();
  const note = habit.getByLabel('¿Qué pasó? (opcional)');
  await note.fill('me quedé en el celular hasta tarde');
  await note.blur();
  await page.reload();
  await draw(page, PATTERN);
  await expect(page.getByRole('article').first().getByLabel('¿Qué pasó? (opcional)')).toHaveValue('me quedé en el celular hasta tarde');
});

test('2.13: una meta cada 3 días: suman ⭐ para Val Q (solo números) y no hay premios que reclamar', async ({ page }) => {
  await setupManual(page);
  // Siete días limpios: del viernes 13 hacia atrás hasta el sábado 7.
  await page.clock.setFixedTime(new Date('2026-11-13T21:00:00-04:00'));
  await page.reload();
  await draw(page, PATTERN);
  await expect(page.getByRole('heading', { name: 'Día 7 de 90' })).toBeVisible();
  for (let i = 0; i < 6; i++) {
    await markClean(page);
    if (i === 5) await expect(page.getByRole('status').filter({ hasText: '¡Meta de 6 días de racha! Suma 3 ⭐ en Val Q.' })).toBeVisible();
    await page.getByRole('button', { name: 'Día anterior' }).click();
  }
  await markClean(page);
  await expect(page.getByText(/Reclamar|cofre/i)).toHaveCount(0);

  // Val Q lee tus ⭐ por día: 1 por día limpio y +3 al llegar a 3 y a 6 días de racha.
  const stars = JSON.parse(await page.evaluate(() => localStorage.getItem('bitacora.estrellas') ?? '{}')) as { days: Record<string, number> };
  expect(Object.values(stars.days).reduce((a, b) => a + b, 0)).toBe(7 + 3 + 3);
  expect(JSON.stringify(stars)).not.toContain('Cigarro');
});

test('semana victoriosa: el promedio con Val Q', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('val-quirurgico.semanas', JSON.stringify({ v: 1, start: '2026-11-07', weeks: { '2026-11-07': 70 }, at: '' }));
  });
  await page.clock.install({ time: SATURDAY_NIGHT });
  await page.goto('./');
  const config = {
    app: 'bitacora',
    kind: 'config',
    habits: [{ id: 'uno', name: 'Hábito uno', q: '¿Día limpio?', ok: 'Limpio', fail: 'Caí', phrase: '' }],
    triggers: ['Estrés'],
  };
  await page.locator('input[type=file]').setInputFiles({ name: 'config.txt', mimeType: 'text/plain', buffer: Buffer.from(JSON.stringify(config)) });
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('button', { name: /^Hoy/ }).click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await createPattern(page);
  await expect(page.getByRole('heading', { name: 'Día 1 de 90' })).toBeVisible();

  await page.clock.setFixedTime(new Date('2026-11-13T21:00:00-04:00'));
  await page.reload();
  await draw(page, PATTERN);
  for (let i = 0; i < 7; i++) {
    await page.getByRole('article', { name: 'Hábito uno' }).getByRole('button', { name: 'Limpio' }).click();
    if (i < 6) await page.getByRole('button', { name: 'Día anterior' }).click();
  }
  await nav(page, 'Análisis');
  await expect(page.getByLabel('Tus semanas').locator('.col.victory')).toHaveCount(1);
  const share = await page.evaluate(() => localStorage.getItem('bitacora.semanas') ?? '');
  expect(share).toContain('"2026-11-07":100');
  expect(share).not.toContain('Hábito');
});

test('carga una configuración vieja con premios: ya no se muestran (ni Bs ni lo «recuperado»)', async ({ page }) => {
  await page.clock.install({ time: SATURDAY_NIGHT });
  await page.goto('./');
  const config = {
    app: 'bitacora',
    kind: 'config',
    habits: [
      { id: 'uno', name: 'Hábito uno', q: '¿Día limpio?', ok: 'Limpio', fail: 'Caí', phrase: 'Frase uno', value: { kind: 'bs', amount: 15 } },
      { id: 'dos', name: 'Hábito dos', q: '¿Cumplí?', ok: 'Sí', fail: 'No', phrase: '', value: { kind: 'dias', amount: 1, label: 'Mente clara' } },
    ],
    triggers: ['Estrés', 'Cansancio'],
    milestones: [{ day: 7, name: 'Premio siete', price: 100 }],
    grand: { name: 'Gran premio de prueba', price: 500 },
    partyBonus: 200,
  };
  await page.locator('input[type=file]').setInputFiles({ name: 'config.txt', mimeType: 'text/plain', buffer: Buffer.from(JSON.stringify(config)) });
  await expect(page.getByText('1. Hábito uno')).toBeVisible();
  await expect(page.getByText(/gran premio/i)).toHaveCount(0);
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('button', { name: /^Hoy/ }).click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await createPattern(page);

  // 2.12: los premios viven en Val Q; Bitácora ya no los muestra.
  await expect(page.getByRole('button', { name: 'Tu meta' })).toHaveCount(0);
  await expect(page.getByText('Gran premio de prueba')).toHaveCount(0);
  await expect(page.getByText('Premio siete')).toHaveCount(0);
  // 2.10: ya no se muestra lo «recuperado» ni el botón de la fiesta (los datos quedan guardados).
  await page.getByRole('article', { name: 'Hábito dos' }).getByRole('button', { name: 'Sí' }).click();
  await expect(page.getByLabel('Lo que recuperas')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Dije no a una fiesta' })).toHaveCount(0);
  // Sin dinero: los montos del archivo quedan guardados, pero no se muestran.
  await expect(page.getByText(/Bs\s?\d/)).toHaveCount(0);
});

test('2.12: agregar otro vicio (7.º hábito) no te quita la racha; el máximo es 10', async ({ page }) => {
  await page.clock.install({ time: SATURDAY_NIGHT });
  await page.goto('./');
  const names = ['Uno', 'Dos', 'Tres', 'Cuatro', 'Cinco', 'Seis'].map((n) => `Hábito ${n}`);
  const config = {
    app: 'bitacora',
    kind: 'config',
    habits: names.map((name, i) => ({ id: `h${i}`, name, q: '¿Día limpio?', ok: 'Limpio', fail: 'Caí', phrase: '' })),
    triggers: ['Estrés'],
  };
  await page.locator('input[type=file]').setInputFiles({ name: 'config.txt', mimeType: 'text/plain', buffer: Buffer.from(JSON.stringify(config)) });
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await page.getByRole('button', { name: /^Hoy/ }).click();
  await page.getByRole('button', { name: 'Siguiente' }).click();
  await createPattern(page);
  for (const name of names) await page.getByRole('article', { name }).getByRole('button', { name: 'Limpio' }).click();
  await expect(page.getByLabel('Racha').locator('.big')).toHaveText('1');

  // Con 6 hábitos ya se puede agregar otro (en la 2.11 el campo desaparecía).
  await nav(page, 'Ajustes');
  await expect(page.getByText('6/10')).toBeVisible();
  await page.getByLabel('Nuevo hábito').fill('Otro vicio');
  await page.getByLabel('Nuevo hábito').press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Tu racha y tus días pasados no cambian' })).toBeVisible();
  await expect(page.getByText('7/10')).toBeVisible();

  // Hoy ya era un día limpio: el nuevo cuenta desde mañana y la racha sigue igual.
  await nav(page, 'Hoy');
  await expect(page.getByLabel('Racha').locator('.big')).toHaveText('1');
  await expect(page.getByRole('article', { name: 'Otro vicio' })).toHaveCount(0);

  // Al día siguiente ya aparece, y el día de ayer sigue limpio.
  await page.clock.setFixedTime(new Date('2026-11-08T21:00:00-04:00'));
  await page.reload();
  await draw(page, PATTERN);
  await expect(page.getByRole('article', { name: 'Otro vicio' })).toBeVisible();
  await expect(page.getByLabel('Racha').locator('.big')).toHaveText('1');

  // Hasta 10 hábitos; después avisa que es el máximo.
  await nav(page, 'Ajustes');
  for (const n of ['Ocho', 'Nueve', 'Diez']) {
    await page.getByLabel('Nuevo hábito').fill(`Hábito ${n}`);
    await page.getByLabel('Nuevo hábito').press('Enter');
  }
  await expect(page.getByText('10/10')).toBeVisible();
  await expect(page.getByText('Llegaste a 10 hábitos')).toBeVisible();
  await expect(page.getByLabel('Nuevo hábito')).toHaveCount(0);
});

test('se puede pegar la configuración como texto', async ({ page }) => {
  await page.clock.install({ time: SATURDAY_NIGHT });
  await page.goto('./');
  await page.getByRole('button', { name: 'Pegar mi configuración o un respaldo' }).click();
  const config = { app: 'bitacora', kind: 'config', habits: [{ name: 'Hábito pegado' }], triggers: ['Estrés'] };
  const box = page.getByLabel('Configuración o respaldo en texto');
  // Si pegas solo el nombre del archivo, te lo dice claro.
  await box.fill('bitacora-configuracion-v2.txt ..');
  await page.getByRole('button', { name: 'Usar este texto' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Pegaste solo el nombre del archivo' })).toBeVisible();
  // Con texto de más alrededor, igual funciona.
  await box.fill(`Aquí va:\n${JSON.stringify(config, null, 2)}\nlisto`);
  await page.getByRole('button', { name: 'Usar este texto' }).click();
  await expect(page.getByText('1. Hábito pegado')).toBeVisible();
});

test('respaldo: se copia como texto y se restaura con su patrón', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await setupManual(page);
  await markClean(page);
  await nav(page, 'Ajustes');
  await page.getByRole('button', { name: 'Copiar respaldo' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Respaldo copiado' })).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain('"app":"bitacora"');
  expect(text).not.toContain('Cigarro');

  await page.getByRole('button', { name: 'Pegar un respaldo o una configuración' }).click();
  await page.getByLabel('Texto del respaldo o de la configuración').fill(text);
  await page.getByRole('button', { name: 'Usar este texto' }).click();
  await expect(page.getByRole('heading', { name: 'Patrón del respaldo' })).toBeVisible();
  await draw(page, PATTERN);
  await page.getByRole('button', { name: 'Restaurar', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Respaldo restaurado' })).toBeVisible();
});

test('huella: se activa y abre la app', async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  try {
    await cdp.send('WebAuthn.addVirtualAuthenticator', {
      options: {
        protocol: 'ctap2',
        ctap2Version: 'ctap2_1',
        transport: 'internal',
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        hasPrf: true,
        automaticPresenceSimulation: true,
      },
    });
  } catch {
    test.skip(true, 'Este Chromium no simula huella con PRF');
  }
  await setupManual(page);
  await nav(page, 'Ajustes');
  await page.getByRole('button', { name: 'Activar' }).first().click();
  await expect(page.getByRole('status').filter({ hasText: 'Huella activada.' })).toBeVisible();
  await page.getByRole('button', { name: 'Bloquear', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Día 1 de 90' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Día 1 de 90' })).toBeVisible();
});

test('si el ciclo empieza mañana, se puede empezar hoy', async ({ page }) => {
  await setupManual(page, 'Mañana');
  await expect(page.getByText('Empieza el domingo 8 de noviembre')).toBeVisible();
  await page.getByRole('button', { name: 'Prefiero empezar hoy' }).click();
  await expect(page.getByRole('heading', { name: 'Día 1 de 90' })).toBeVisible();
});

test('el candado bloquea la app al instante', async ({ page }) => {
  await setupManual(page);
  await page.getByRole('button', { name: 'Bloquear ahora' }).click();
  await expect(page.getByText('Dibuja tu patrón')).toBeVisible();
});

test('borra la bóveda de prueba de la versión con PIN y empieza de cero', async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('bitacora.vault', '{"v":1,"prueba":true}');
      sessionStorage.setItem('seeded', '1');
    }
  });
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'Configurar a mano' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('bitacora.vault'))).toBeNull();
});

test('«Cómo funciona»: aviso la primera vez y guía en Ajustes', async ({ page }) => {
  await setupManual(page);
  const banner = page.getByRole('region', { name: 'Cómo funciona' });
  await expect(banner).toContainText('¿Cómo funciona Bitácora?');
  await banner.getByRole('button', { name: 'Ver' }).click();
  const help = page.getByRole('dialog', { name: 'Cómo funciona' });
  await expect(help).toContainText('Insignias');
  await expect(help).toContainText(/semana victoriosa/i);
  await help.getByRole('button', { name: 'Entendido' }).click();
  await expect(banner).toHaveCount(0);
  await nav(page, 'Ajustes');
  await page.getByRole('button', { name: 'Ver', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Cómo funciona' })).toBeVisible();
});

test('apariencia: negro puro, color y letra grande, también en el bloqueo', async ({ page }) => {
  await setupManual(page);
  await nav(page, 'Ajustes');
  await page.getByRole('group', { name: 'Tema' }).getByRole('button', { name: 'Negro' }).click();
  await page.getByRole('group', { name: 'Color' }).getByRole('button', { name: 'Violeta' }).click();
  await page.getByRole('group', { name: 'Tamaño de letra' }).getByRole('button', { name: 'Grande' }).click();
  const html = page.locator('html');
  await expect(html).toHaveAttribute('data-theme', 'black');
  await expect(html).toHaveAttribute('data-accent', 'violeta');
  await expect(html).toHaveAttribute('data-size', 'grande');
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(0, 0, 0)');
  await page.reload();
  await expect(page.getByText('Dibuja tu patrón')).toBeVisible();
  await expect(html).toHaveAttribute('data-theme', 'black');
  await expect(html).toHaveAttribute('data-accent', 'violeta');
  await draw(page, PATTERN);
  await expect(page.getByRole('heading', { name: 'Día 1 de 90' })).toBeVisible();
  await expect(html).toHaveAttribute('data-size', 'grande');
});

test('historial: al empezar un ciclo nuevo queda el resumen del anterior', async ({ page }) => {
  await setupManual(page);
  await markClean(page);
  await nav(page, 'Ajustes');
  await page.getByRole('button', { name: 'Nuevo', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Empezar' }).click();
  await nav(page, 'Análisis');
  await expect(page.getByLabel('Ciclos anteriores')).toContainText('1 de 1 días limpios');
});

test('modo prueba: mueve la fecha y no toca tus datos reales', async ({ page }) => {
  await setupManual(page);
  await nav(page, 'Ajustes');
  await page.getByRole('button', { name: 'Probar', exact: true }).click();
  const bar = page.getByRole('region', { name: 'Modo prueba' });
  await expect(bar).toContainText('sábado 7 de noviembre');
  await bar.getByRole('button', { name: 'Día siguiente en la prueba' }).click();
  await expect(bar).toContainText('domingo 8 de noviembre');
  await nav(page, 'Hoy');
  await expect(page.getByRole('heading', { name: 'Día 2 de 90' })).toBeVisible();
  await markClean(page);
  await expect(page.getByLabel('Racha').locator('.big')).toHaveText('1');
  await bar.getByRole('button', { name: 'Salir' }).click();
  await expect(page.getByRole('heading', { name: 'Día 1 de 90' })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Cigarro' }).getByRole('button', { name: 'Limpio' })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByLabel('Racha').locator('.big')).toHaveText('0');
});

test('el botón «SOS» del widget abre el SOS', async ({ page }) => {
  await setupManual(page);
  await page.goto('./?urgencia=1');
  await draw(page, PATTERN);
  await expect(page.getByRole('dialog', { name: 'SOS' })).toBeVisible();
  expect(page.url()).not.toContain('urgencia');
});

test('la bienvenida funciona sin internet y explica cómo instalar', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByRole('region', { name: 'Instalar la app' })).toContainText('«Instalar aplicación»');
  await expect
    .poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), { timeout: 15_000 })
    .toBeGreaterThan(0);
});

test('si la app ya está instalada, lo dice en vez de pedir instalarla', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'getInstalledRelatedApps', { value: async () => [{ platform: 'webapp' }] });
  });
  await page.goto('./');
  await expect(page.getByRole('status', { name: 'App instalada' })).toContainText('Ya la tienes instalada');
  await expect(page.getByRole('region', { name: 'Instalar la app' })).toHaveCount(0);
});

test('2.13: horas de riesgo, racha congelada, día libre y mapa del ciclo', async ({ page }) => {
  await setupManual(page);
  await markClean(page);
  // 22:30: «¿cómo vas?» con un toque y tu plan de una línea.
  await page.clock.setFixedTime(new Date('2026-11-07T22:30:00-04:00'));
  await page.reload();
  await draw(page, PATTERN);
  const risk = page.getByRole('region', { name: 'Horas de riesgo' });
  await risk.getByRole('button', { name: 'Me cuesta' }).click();
  await risk.getByLabel('Tu plan de una línea').fill('dejo el celular en la sala');
  await risk.getByRole('button', { name: 'Guardar mi plan' }).click();
  await expect(risk).toHaveCount(0);
  const raw = await page.evaluate(() => localStorage.getItem('bitacora.vault2') ?? '');
  expect(raw).not.toContain('celular en la sala');

  // Domingo 8 sin marcar; lunes 9: la racha está congelada, no perdida.
  await page.clock.setFixedTime(new Date('2026-11-09T21:00:00-04:00'));
  await page.reload();
  await draw(page, PATTERN);
  const frozen = page.getByRole('region', { name: 'Racha congelada' });
  await expect(frozen).toContainText('¿Retomas tu racha?');
  await markClean(page);
  await expect(frozen).toHaveCount(0);
  await expect(page.getByLabel('Racha').locator('.big')).toHaveText('2');

  // Martes 10: día libre (1 por semana).
  await page.clock.setFixedTime(new Date('2026-11-10T21:00:00-04:00'));
  await page.reload();
  await draw(page, PATTERN);
  await page.getByRole('button', { name: /Hoy es mi día libre/ }).click();
  await expect(page.getByRole('region', { name: 'Día libre' })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Cigarro' })).toHaveCount(0);

  // Análisis: cuadritos numerados y la guía.
  await nav(page, 'Análisis');
  await expect(page.getByText('Cómo leer tu análisis (1 minuto)')).toBeVisible();
  const map = page.getByRole('grid', { name: 'Días del ciclo por semana' });
  await expect(map.getByRole('gridcell', { name: /^Día 1,.*limpio/ })).toHaveText('1');
  await expect(map.getByRole('gridcell', { name: /^Día 4,.*día libre/ })).toHaveText('🌴');
});