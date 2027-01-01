// Browser verification uses a synthetic database and never accepts an external API URL.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { chromium } from '../frontend/node_modules/playwright/index.mjs';
import { disposableBackend, runFixture, startFixture } from '../backend/tests/helpers/disposable.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const report = path.join(root, 'artifacts/browser');
fs.mkdirSync(report, { recursive: true });
const fixture = disposableBackend();
const temporary = 'Synthetic-' + randomBytes(20).toString('hex') + '!';
const personal = 'Personal-' + randomBytes(20).toString('hex') + '!';
const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF');
let running, browser;
const checks = [];
try {
  fs.rmSync(path.join(fixture.root, 'frontend/dist'), { recursive: true });
  fs.symlinkSync(path.join(root, 'frontend/dist'), path.join(fixture.root, 'frontend/dist'), process.platform === 'win32' ? 'junction' : 'dir');
  const setup = runFixture(fixture, `import {getStore,saveStore,db,DOC_TEMPLATE} from './src/db/database.js';
import {hashPassword} from './src/security/passwords.js';
import fs from 'node:fs';
const state=getStore();
const encoded=await hashPassword(fs.readFileSync(0,'utf8'));
const user=(id,name,role,branch,bank_scope='all_bank')=>({id,name,email:id+'@example.test',role,branch,bank_scope,active:true,auth_version:1,must_change_password:false,password_hash:encoded});
state.users=[{...user('fixture-super','Operator Uji Sintetis','super_admin','BANDUNG'),email:'operator@example.test',must_change_password:true},user('fixture-sm','SM Uji Siantar','sales_manager','PEMATNGSIANTAR'),user('fixture-bsi','Admin Uji BSI','admin_branch','BSI SIANTAR 2','bsi_only'),user('fixture-marketing','Marketing Uji Siantar','marketing','PEMATANGSIANTAR','bsi_only')];
state.applications=[{...state.applications[0],id:'fixture-app',app_no:'APP-UJI',lead_name:'Nasabah Sintetis',stage:'upload_dokumen',rejected:false,history:[],stage_data:{},pending:{party:'admin_ops',type:'pemeriksaan'},checklist:DOC_TEMPLATE.map(d=>({...d,status:null,versions:0,filename:null}))}];
state.applications.push({...state.applications[0],id:'fixture-booking',app_no:'APP-KOREKSI',lead_name:'Booking Sintetis',lead_id:null,stage:'booking_live',stage_index:6,is_draft:false,pending:null,booking:{date:'2026-12-05',credit_no:'UJI'},checklist:[]});
state.claims=[{...state.claims[0],id:'fixture-claim',claim_no:'KLAIM-UJI',lead_name:'Nasabah Sintetis',amount:250000,status:'SUBMITTED',paid_at:null,paid_by:null,history:[]}];
state.leads=[{id:'fixture-pool-siantar-1',name:'Nasabah Pool Siantar',phone:'081260001111',mobile_phone:'081260001111',telephone:'',nopen:'13001111',nip:'13001111',birth_date:'1964-04-10',age:62,pension_salary:4500000,city:'Pematangsiantar',branch:'PEMATANGSIANTAR',source:'Uji Sintetis',status:'baru',follow_up_date:'2026-12-05',assigned_to:null,assigned_name:null,sales_manager_id:null,sales_manager_name:null,notes:'',activities:[],documents:[],created_at:new Date().toISOString(),updated_at:new Date().toISOString()}];state.lead_requests=[];state.imports=[];state.parameter_proposals=[];state.audit_logs=[];state.simulations=[];
saveStore();db.close();`, 'development', temporary);
  assert.equal(setup.status, 0, setup.stderr);
  running = await startFixture(fixture, 'production');
  const winChrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  if (process.argv.includes('--system-chromium')) {
    const sysExec = process.platform === 'win32' && fs.existsSync(winChrome) ? winChrome : '/usr/bin/chromium';
    browser = await chromium.launch({ executablePath: sysExec, headless: true });
  } else {
    try {
      browser = await chromium.launch({ headless: true });
    } catch (launchErr) {
      if (process.platform === 'win32' && fs.existsSync(winChrome) && String(launchErr?.message || '').includes('Executable')) {
        browser = await chromium.launch({ executablePath: winChrome, headless: true });
      } else {
        throw launchErr;
      }
    }
  }
  const context = await browser.newContext({ viewport: { width: 1440, height: 1050 }, serviceWorkers: 'block' });
  await context.route('**/*', async route => {
    const url = route.request().url();
    if (url.startsWith(running.base) || url.startsWith('blob:') || url.startsWith('data:')) await route.continue(); else await route.abort();
  });
  await context.addInitScript(() => sessionStorage.setItem('lp_bypass_pwa', '1'));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.accept('Dokumen tidak terbaca, mohon unggah ulang.'));
  await page.goto(running.base + '/login?demo=1');
  await page.getByTestId('login-email-input').waitFor();
  assert.equal(await page.getByTestId('login-email-input').inputValue(), '');
  assert.equal(await page.getByTestId('login-password-input').inputValue(), '');
  assert.equal(await page.getByTestId('quick-role-panel').count(), 0);
  await page.getByTestId('login-email-input').fill('operator@example.test');
  await page.getByTestId('login-password-input').fill(temporary);
  await page.getByTestId('login-submit-button').click();
  await page.getByTestId('password-change-gate').waitFor();
  await page.locator('#initial-current').fill(temporary);
  await page.locator('#initial-new').fill(personal);
  await page.locator('#initial-confirm').fill(personal);
  await page.getByRole('button', { name: 'Simpan dan lanjutkan' }).click();
  await page.getByTestId('nav-pengaturan').waitFor();
  checks.push('production login has no demo credentials; first-login password gate completes');
  await page.getByTestId('nav-pengaturan').click();
  await page.getByTestId('restore-button').waitFor();
  assert.equal(await page.getByTestId('restore-button').isDisabled(), true);
  await page.screenshot({ path: path.join(report, 'settings-production.png'), fullPage: true });
  checks.push('production settings render; browser restore is disabled');
  await page.getByTestId('nav-pengguna').click();
  await page.getByTestId('edit-user-fixture-marketing').click();
  await page.getByTestId('user-form-manager').click();
  await page.getByRole('option', { name: 'SM Uji Siantar (PEMATANGSIANTAR) • All Bank', exact: true }).click();
  const assigned = page.waitForResponse(response => response.url().endsWith('/api/users/fixture-marketing') && response.request().method() === 'PATCH');
  await page.getByTestId('user-form-submit').click();
  assert.equal((await assigned).status(), 200);
  await page.getByTestId('user-row-fixture-marketing').getByText('SM: SM Uji Siantar', { exact: true }).waitFor();
  assert.equal(await page.getByTestId('user-scope-fixture-marketing').innerText(), 'Khusus BSI');
  await page.screenshot({ path: path.join(report, 'siantar-supervisor-selection.png'), fullPage: true });
  checks.push('approved Siantar aliases display consistently; a supervisor can be assigned while BSI scope remains');
  await page.getByTestId('nav-progress').click();
  await page.getByTestId('progress-row-fixture-booking').click();
  const detailModal = page.getByTestId('app-detail-sheet');
  await detailModal.waitFor();
  const modalBox = await detailModal.boundingBox();
  assert.ok(modalBox && Math.abs((modalBox.x + modalBox.width / 2) - page.viewportSize().width / 2) <= 24, 'progress detail modal must be centered horizontally');
  const correct = async (action) => {
    await page.getByTestId(`action-${action}`).click();
    const dialog = page.getByTestId('application-correction-dialog');
    await dialog.waitFor();
    const submit = dialog.getByTestId('correction-submit');
    if (action === 'cancel_application') {
      assert.equal(await dialog.getByTestId('correction-dummy').isChecked(), false);
      await dialog.getByTestId('correction-dummy').check();
    }
    await dialog.getByTestId('correction-reason').fill('Salah input data sintetis');
    assert.ok(await submit.isDisabled());
    await dialog.getByTestId('correction-app-no').fill('APP-KOREKSI');
    const bounds = await dialog.boundingBox();
    assert.ok(bounds && bounds.x >= 0 && bounds.x + bounds.width <= page.viewportSize().width + 1);
    const response = page.waitForResponse(r => r.url().endsWith('/applications/fixture-booking/action') && r.request().method() === 'POST');
    await submit.click();
    assert.equal((await response).status(), 200);
    await dialog.waitFor({ state: 'hidden' });
  };
  await correct('cancel_application');
  await page.getByTestId('action-restore_application').waitFor();
  assert.equal(await page.getByTestId('action-delete_application').count(), 1);
  await page.getByTestId('stage-booking_live').getByText('Tidak aktif').waitFor();
  await page.keyboard.press('Escape');
  await page.getByTestId('progress-stage-filter').selectOption('cancelled');
  await page.getByTestId('progress-row-fixture-booking').getByTestId('badge-app-cancelled').click();
  await page.setViewportSize({ width: 390, height: 844 });
  await correct('restore_application');
  await page.getByTestId('booking-info').waitFor();
  await correct('correct_booking_rejected');
  await page.getByTestId('stage-tracker').getByText('Pengajuan Ditolak Bank').waitFor();
  const bookingStep = page.getByTestId('stage-booking_live');
  await bookingStep.getByText('Tidak aktif').waitFor();
  assert.equal(await bookingStep.locator('svg').count(), 0);
  assert.equal(await page.getByTestId('booking-info').count(), 0);
  checks.push('booking cancellation protects history, restore and rejection clear the green booking indicator on mobile');
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1440, height: 1050 });
  await page.getByTestId('progress-stage-filter').selectOption('');
  await page.getByTestId('progress-row-fixture-app').click();
  await page.getByTestId('doc-checklist').waitFor();
  const chooserPromise = page.waitForEvent('filechooser');
  await page.getByTestId('upload-ktp_pasangan').click();
  const chooser = await chooserPromise;
  await chooser.setFiles({ name: 'berkas-uji.pdf', mimeType: 'application/pdf', buffer: pdf });
  const row = page.getByTestId('doc-row-ktp_pasangan');
  await row.getByRole('button', { name: 'berkas-uji.pdf' }).waitFor();
  await page.getByTestId('accept-ktp_pasangan').click();
  await page.getByText('Buka dan periksa berkas terbaru sebelum menyetujui.').waitFor();
  await row.getByRole('button', { name: 'berkas-uji.pdf' }).click();
  await page.getByTestId('file-preview-modal').waitFor();
  await page.getByTestId('file-preview-close').click();
  const accepted = page.waitForResponse(response => response.url().endsWith('/ktp_pasangan/review') && response.request().method() === 'POST', { timeout: 5000 });
  await page.getByTestId('accept-ktp_pasangan').click();
  assert.equal((await accepted).status(), 200);
  await row.getByText('DITERIMA', { exact: true }).waitFor();
  assert.equal(await page.getByTestId('doc-row-kk').getByText('KOSONG', { exact: true }).count(), 1);
  await page.screenshot({ path: path.join(report, 'individual-document-review.png'), fullPage: true });
  checks.push('a document needs opening before acceptance; accepting one leaves other documents pending');
  await page.keyboard.press('Escape');
  await page.getByTestId('nav-klaim').click();
  await page.getByTestId('claim-row-fixture-claim').click();
  await page.getByTestId('claim-approve').click();
  await page.getByTestId('claim-file-input').waitFor();
  await page.getByTestId('claim-detail-dialog').getByText('APPROVED', { exact: true }).first().waitFor();
  assert.equal(await page.getByTestId('claim-detail-dialog').getByText(/^Dibayar /).count(), 0);
  await page.screenshot({ path: path.join(report, 'claim-approved-awaiting-payment.png'), fullPage: true });
  await page.getByTestId('claim-file-input').setInputFiles({ name: 'transfer-uji.pdf', mimeType: 'application/pdf', buffer: pdf });
  await page.getByTestId('claim-pay').click();
  await page.getByTestId('claim-detail-dialog').getByText('PAID', { exact: true }).first().waitFor();
  checks.push('claim approval waits for payment; payment with a transfer proof reaches PAID');
  await page.keyboard.press('Escape');
  // Mobile viewport check (iPhone 390x844): AutoDistributeModal anti-overflow, auto-preview & 1-click sticky execute
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(running.base + '/leads');
  await page.getByTestId('auto-distribute-button').waitFor();
  await page.getByTestId('auto-distribute-button').click();
  const autoDistModal = page.getByTestId('auto-distribute-modal');
  await autoDistModal.waitFor();
  await page.getByTestId('autodist-live-status').getByText(/Siap menyebarkan 1 data/).waitFor({ timeout: 8000 });
  const mobileMetrics = await page.evaluate(() => {
    const modal = document.querySelector('[data-testid="auto-distribute-modal"]');
    const btn = document.querySelector('[data-testid="autodist-execute-btn"]');
    const modalRect = modal.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    return {
      modalScrollWidth: modal.scrollWidth,
      modalClientWidth: modal.clientWidth,
      modalLeft: modalRect.left,
      modalRight: modalRect.right,
      btnTop: btnRect.top,
      btnBottom: btnRect.bottom,
      btnDisabled: btn.disabled,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight
    };
  });
  assert.ok(mobileMetrics.modalScrollWidth <= mobileMetrics.modalClientWidth + 1, `Modal overflow horizontal: ${JSON.stringify(mobileMetrics)}`);
  assert.ok(mobileMetrics.modalLeft >= 0 && mobileMetrics.modalRight <= mobileMetrics.viewportWidth + 1, `Modal keluar batas layar HP: ${JSON.stringify(mobileMetrics)}`);
  assert.ok(mobileMetrics.btnTop >= 0 && mobileMetrics.btnBottom <= mobileMetrics.viewportHeight, `Tombol eksekusi tidak sticky di viewport HP: ${JSON.stringify(mobileMetrics)}`);
  assert.equal(mobileMetrics.btnDisabled, false, 'Tombol eksekusi harus langsung aktif lewat auto-preview tanpa klik preview manual');
  await page.screenshot({ path: path.join(report, 'mobile-autodist-390x844.png'), fullPage: false });
  const distResp = page.waitForResponse(response => response.url().endsWith('/api/leads/auto-distribute') && response.request().method() === 'POST', { timeout: 8000 });
  await page.getByTestId('autodist-execute-btn').click();
  assert.equal((await distResp).status(), 200);
  await autoDistModal.waitFor({ state: 'hidden', timeout: 8000 });
  checks.push('mobile 390x844 AutoDistributeModal has zero horizontal overflow, auto-preview enabled, sticky CTA visible, and 1-click execute succeeds');
  assert.deepEqual(errors, [], 'No uncaught browser application errors');
  fs.writeFileSync(path.join(report, 'result.json'), JSON.stringify({ status: 'passed', checks, browser: await browser.version(), live_data_used: false }, null, 2));
  console.log('BROWSER PASSED: login/password gate, settings, Siantar supervisor selection, individual document review and approval/payment. Synthetic data only.');
} catch (error) {
  fs.writeFileSync(path.join(report, 'result.json'), JSON.stringify({ status: 'failed', checks, error: error.message, live_data_used: false }, null, 2));
  throw error;
} finally {
  if (browser) await browser.close();
  if (running) await running.stop();
  fixture.cleanup();
}
