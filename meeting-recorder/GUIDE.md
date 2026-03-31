# 🎙️ Enregistreur de réunion — Guide de déploiement

## Prérequis (à faire une seule fois)

### 1. Installer Node.js
Télécharge et installe depuis https://nodejs.org (version LTS)

Vérifie dans le Terminal :
```
node -v
npm -v
```

### 2. Installer Vercel CLI
```
npm install -g vercel
```

### 3. Créer tes comptes (si pas encore fait)
- **Vercel** (gratuit) → https://vercel.com — crée un compte avec GitHub
- **OpenAI** → https://platform.openai.com — crée un compte, ajoute ~5€ de crédit
- **Anthropic** → https://console.anthropic.com — récupère ta clé API existante

---

## Récupérer tes clés API

### Clé OpenAI (Whisper)
1. Va sur https://platform.openai.com/api-keys
2. Clique "Create new secret key"
3. Copie la clé (commence par `sk-...`)

### Clé Anthropic (Claude)
1. Va sur https://console.anthropic.com/settings/keys
2. Copie ta clé existante ou crée-en une nouvelle

---

## Déploiement (5 commandes)

Ouvre le **Terminal** sur ton Mac et tape :

```bash
# 1. Va dans le dossier du projet
cd ~/Downloads/meeting-recorder

# 2. Installe les dépendances
npm install

# 3. Connecte-toi à Vercel
vercel login

# 4. Déploie (suit les instructions : appuie Entrée à chaque question)
vercel --prod

# 5. Ajoute tes clés API secrètes
vercel env add OPENAI_API_KEY
# → colle ta clé OpenAI quand demandé, appuie Entrée
# → sélectionne "Production", appuie Entrée

vercel env add ANTHROPIC_API_KEY
# → colle ta clé Anthropic quand demandé, appuie Entrée
# → sélectionne "Production", appuie Entrée

# 6. Redéploie pour prendre en compte les clés
vercel --prod
```

À la fin, Vercel te donne une URL du type :
**https://meeting-recorder-xxx.vercel.app**

---

## Installer l'appli sur iPhone

1. Ouvre l'URL dans **Safari** sur ton iPhone
2. Appuie sur le bouton **Partager** (carré avec flèche)
3. Appuie sur **"Sur l'écran d'accueil"**
4. Appuie **"Ajouter"**

L'appli apparaît sur ton écran d'accueil comme une vraie appli !

---

## Utilisation sur iPhone

1. Lance l'appli depuis l'écran d'accueil
2. Appuie sur **▶ Démarrer**
3. Autorise l'accès au micro quand demandé
4. Parle normalement pendant la réunion
5. Appuie **⏹ Arrêter** → Whisper transcrit automatiquement
6. Appuie **✦ Résumer** → Claude génère le résumé

---

## Coût estimé

| Usage | Coût |
|-------|------|
| Réunion 30 min | ~0,18 $ |
| Réunion 1h | ~0,36 $ |
| Hébergement Vercel | Gratuit |
| 20 réunions/mois | ~4-7 $ |

---

## Dépannage

**"Micro non autorisé"** → Paramètres iPhone > Safari > Microphone > Autoriser

**"Erreur Whisper"** → Vérifie que ta clé OpenAI est correcte et que tu as du crédit

**"Erreur Claude"** → Vérifie ta clé Anthropic dans les variables Vercel
