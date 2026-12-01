/* Kin — optional Google Drive backup (client-side, free for personal use).
   Uses Google Identity Services + Drive v3 with the drive.file scope, so Kin
   can only see the files it creates. No Kin server is involved. */
(function (global) {
  'use strict';

  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  const FOLDER_NAME = 'Kin backups';
  const API = 'https://www.googleapis.com';

  let accessToken = '';
  let tokenExpiry = 0;

  function clientId() {
    return String((Kin.state().settings.driveClientId) || '').trim();
  }

  function setClientId(id) {
    Kin.setSettings({ driveClientId: String(id || '').trim() });
  }

  function loadGIS() {
    return new Promise((resolve, reject) => {
      if (global.google && global.google.accounts && global.google.accounts.oauth2) return resolve();
      const existing = global.document.getElementById('kin-gis');
      if (existing) {
        existing.addEventListener('load', () => resolve());
        existing.addEventListener('error', () => reject(new Error('Could not load Google sign-in')));
        return;
      }
      const s = global.document.createElement('script');
      s.id = 'kin-gis';
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error('Could not load Google sign-in — check your connection'));
      global.document.head.appendChild(s);
    });
  }

  async function getToken() {
    if (accessToken && Date.now() < tokenExpiry - 30000) return accessToken;
    const id = clientId();
    if (!id) throw new Error('Add your Google OAuth client ID first');
    await loadGIS();
    return new Promise((resolve, reject) => {
      const client = global.google.accounts.oauth2.initTokenClient({
        client_id: id,
        scope: SCOPE,
        callback: (resp) => {
          if (resp.error) return reject(new Error(resp.error_description || resp.error));
          accessToken = resp.access_token;
          tokenExpiry = Date.now() + (Number(resp.expires_in) || 3600) * 1000;
          resolve(accessToken);
        },
        error_callback: (err) => reject(new Error((err && err.message) || 'Google sign-in failed'))
      });
      client.requestAccessToken({ prompt: 'consent' });
    });
  }

  async function api(path, token, opts) {
    const res = await fetch(`${API}${path}`, Object.assign({ headers: { Authorization: `Bearer ${token}` } }, opts || {}));
    if (!res.ok) {
      let msg = `Drive request failed (${res.status})`;
      try { const j = await res.json(); if (j && j.error && j.error.message) msg = j.error.message; } catch (e) {}
      throw new Error(msg);
    }
    return res;
  }

  async function ensureFolder(token) {
    const q = encodeURIComponent(`name = '${FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`);
    const res = await api(`/drive/v3/files?q=${q}&fields=files(id)`, token);
    const data = await res.json();
    if (data.files && data.files[0]) return data.files[0].id;
    const created = await api('/drive/v3/files?fields=id', token, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' })
    });
    return (await created.json()).id;
  }

  async function save() {
    const token = await getToken();
    const folderId = await ensureFolder(token);
    const stamp = new Date().toISOString().slice(0, 10);
    const name = `kin-backup-${stamp}.json`;
    const data = JSON.stringify(Kin.exportData(), null, 2);
    const boundary = `kin${Date.now()}`;
    const body =
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${data}\r\n` +
      `--${boundary}\r\nContent-Type: application/json\r\n\r\n` +
      JSON.stringify({ name, parents: [folderId] }) + `\r\n--${boundary}--`;
    const res = await api('/upload/drive/v3/files?uploadType=multipart&fields=id,name', token, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': `multipart/related; boundary=${boundary}` },
      body
    });
    Kin.setSettings({ lastBackupAt: Date.now() });
    return res.json();
  }

  async function listBackups() {
    const token = await getToken();
    const q = encodeURIComponent(`name contains 'kin-backup' and mimeType = 'application/json' and trashed = false`);
    const res = await api(`/drive/v3/files?q=${q}&fields=files(id,name,modifiedTime)&orderBy=modifiedTime desc`, token);
    const data = await res.json();
    return data.files || [];
  }

  async function restore(fileId) {
    const token = await getToken();
    const res = await api(`/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`, token);
    return JSON.parse(await res.text());
  }

  Kin.drive = {
    save,
    restore,
    listBackups,
    setClientId,
    clientId,
    isConfigured: () => !!clientId()
  };
})(window);