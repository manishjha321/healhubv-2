/**
 * firebase-messaging-sw.js
 * Place this file in your /public folder (NOT in /src).
 *
 * This service worker handles push notifications when the app is:
 *  - In the background
 *  - Tab is closed
 *  - Browser is minimized
 *
 * For foreground notifications (app is open), see usePushNotifications.js
 *
 * SETUP STEPS:
 * 1. Place this file at /public/firebase-messaging-sw.js
 * 2. Replace the firebaseConfig values below with your actual config
 *    (Firebase Console → Project Settings → Your apps → SDK setup)
 * 3. Get your VAPID key:
 *    Firebase Console → Project Settings → Cloud Messaging → Web Push certificates
 *    → Generate key pair → copy the Key pair value
 * 4. Add to your .env:
 *    REACT_APP_FCM_VAPID_KEY=your_vapid_key_here
 * 5. Firebase Cloud Messaging is 100% free — no daily limits
 */

importScripts('https://www.gstatic.com/firebasejs/10.7.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.7.0/firebase-messaging-compat.js');

// ─── REPLACE WITH YOUR ACTUAL FIREBASE CONFIG ─────────────────────────────
// Copy from: Firebase Console → Project Settings → General → Your apps → Firebase SDK snippet
firebase.initializeApp({
  apiKey           : "YOUR_API_KEY",
  authDomain       : "YOUR_PROJECT.firebaseapp.com",
  projectId        : "YOUR_PROJECT_ID",
  storageBucket    : "YOUR_PROJECT.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId            : "YOUR_APP_ID",
});
// ─────────────────────────────────────────────────────────────────────────

const messaging = firebase.messaging();

/**
 * Handle background push notifications.
 * Called when a push arrives and the app tab is not in focus.
 * Firebase automatically shows the notification — this handler lets you
 * customise the title, body, icon, and click action.
 */
messaging.onBackgroundMessage((payload) => {
  console.log('[SW] Background push received:', payload);

  const { title, body } = payload.notification || {};
  const url = payload.fcmOptions?.link || '/';

  self.registration.showNotification(title || 'HealHub 💙', {
    body   : body || 'You have a new notification from HealHub.',
    icon   : '/logo192.png',
    badge  : '/logo192.png',
    tag    : 'healhub-notification', // replaces previous notification of same tag
    data   : { url },
    actions: [
      { action: 'open',    title: 'Open HealHub' },
      { action: 'dismiss', title: 'Dismiss'      },
    ],
  });
});

/**
 * Handle notification click — opens the app at the relevant URL.
 * e.g. clicking "Your report is ready" opens /insight directly.
 */
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  if (event.action === 'dismiss') return;

  const url = event.notification.data?.url || '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // If HealHub is already open in a tab, focus it
      for (const client of clientList) {
        if (client.url.includes(self.location.origin) && 'focus' in client) {
          client.focus();
          client.navigate(url);
          return;
        }
      }
      // Otherwise open a new tab
      if (clients.openWindow) return clients.openWindow(url);
    })
  );
});