// Configuração do Firebase do TriConecta (projeto triconecta-bdb64).
// Estes valores NÃO são secretos: a segurança vem das regras em firestore.rules.
self.TRI_FIREBASE_CONFIG = {
  apiKey: "AIzaSyD23KPRZA4g74bs20FjhKC_zun4RwOymsc",
  authDomain: "triconecta-bdb64.firebaseapp.com",
  projectId: "triconecta-bdb64",
  storageBucket: "triconecta-bdb64.firebasestorage.app",
  messagingSenderId: "772895553112",
  appId: "1:772895553112:web:3d0276c7576b04a82a7c2d"
};

// Chave pública de notificações (Firebase → Configurações do projeto → Cloud Messaging →
// Certificados push da Web → "Gerar par de chaves"). Enquanto estiver vazia, as notificações ficam desligadas.
self.TRI_VAPID_KEY = 'BMSUPpu2NPd4kGmgmuDr1Rr1hQO4a1lRIEPrhc0jW3AiOqMpXYmtlR-FwfFfGplRHsDGf7vyWlEYloTOqMHFqWk';
