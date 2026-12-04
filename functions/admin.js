// Acesso ao Firebase Admin no formato do firebase-admin 13+ (módulos separados).
'use strict';
const { initializeApp, getApps } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getFirestore } = require('firebase-admin/firestore');
const { getMessaging } = require('firebase-admin/messaging');

module.exports = {
  initializeApp: (opts) => (getApps().length ? getApps()[0] : initializeApp(opts)),
  auth: () => getAuth(),
  firestore: () => getFirestore(),
  messaging: () => getMessaging(),
};
