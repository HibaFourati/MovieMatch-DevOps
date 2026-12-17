# MovieMatch — Projet DevOps CI/CD & IaC

## 1. Présentation du projet

MovieMatch est notre projet annuel de recommandation de films pour les groupes. Chaque membre choisit ses genres préférés et l’application propose des films qui tiennent compte des goûts du groupe.

Pour le module DevOps, nous avons déployé MovieMatch sur Azure. Nous avons utilisé Terraform pour décrire l’infrastructure et GitHub Actions pour automatiser les tests et le déploiement.

## 2. Architecture Azure

```mermaid
flowchart TD
    G["Dépôt GitHub — main"] -->|Push| P["GitHub Actions"]
    P -->|Plan et apply| T["Terraform"]
    T <-->|État distant| S["Conteneur Azure Blob privé"]
    T --> A["Azure App Service — API FastAPI"]
    T --> B["Azure Storage — site statique React"]
    T --> K["Azure Key Vault — secret de démonstration"]
    P -->|Déploie le ZIP| A
    P -->|Publie le build React| B
    U["Navigateur"] -->|Charge le frontend| B
    U -->|Envoie les préférences du groupe| A
    A --> D["CSV MovieLens et catalogue enrichi"]
```

Le frontend React est publié avec l’option **Static Website** d’Azure Storage. Le backend FastAPI tourne sur **Azure App Service**, avec un plan Linux F1.

Le groupe de ressources `rg-moviematch-dev` est en **France Central**. Cette région correspond à l’emplacement des métadonnées du groupe. Le plan App Service, l’API, le stockage du frontend et le coffre Key Vault sont en **Denmark East**. Nous avons conservé le groupe existant et choisi une région autorisée par la politique de notre abonnement pour héberger les services.

## 3. Données et recommandations

Nous avons utilisé les fichiers `movies.csv` et `ratings.csv` de **MovieLens Latest Small** en local. Le catalogue fournit les films et leurs genres. Les évaluations servent à calculer la note moyenne et le nombre de votes de chaque film.

Lorsqu’un groupe demande des recommandations, React envoie les genres choisis à l’API. Le backend compare les préférences de chaque membre aux genres des films. Le classement tient compte de la compatibilité moyenne du groupe, du membre le moins satisfait, de la qualité et de la popularité des films. L’API renvoie les films retenus et les explications de compatibilité.

GitHub Actions télécharge les CSV MovieLens pour les tests. Le ZIP déployé sur App Service contient le backend, les CSV MovieLens et le catalogue enrichi avec les synopsis.

## 4. Structure du dépôt

| Dossier ou fichier | Rôle |
|---|---|
| `frontend/` | Interface React et TypeScript |
| `backend/` | API FastAPI, moteur de recommandation et gestion des rooms |
| `backend/tests/` | Tests Python exécutés avec `pytest` |
| `data/` | Documentation MovieLens et catalogue enrichi dans `data/processed/` |
| `analysis/` | Exploration des données |
| `infra/` | Configuration Terraform |
| `.github/workflows/devops-azure.yml` | Pipeline de tests et de déploiement |

### Fichiers Terraform

| Fichier | Rôle |
|---|---|
| `providers.tf` | Configuration du provider AzureRM |
| `main.tf` | Groupe de ressources et tags |
| `app_service.tf` | Plan App Service et hébergement de l’API |
| `storage.tf` | Compte de stockage et site statique du frontend |
| `key_vault.tf` | Création du coffre Azure Key Vault |
| `variables.tf` | Noms et régions des ressources |
| `outputs.tf` | Noms et URL utilisés par le pipeline |
| `backend.tf` | Configuration de l’état distant |
| `.terraform.lock.hcl` | Version du provider verrouillée pour ce projet |

## 5. Pipeline CI/CD

Un push sur `main` déclenche le workflow **MovieMatch Azure CI-CD**.

1. Le runner installe les dépendances Python et télécharge les CSV MovieLens.
2. Il exécute les scripts de démonstration du moteur, puis les tests `pytest` dans `backend/tests`.
3. Il se connecte à Azure via OIDC et lance `terraform fmt`, `init`, `validate`, `plan` et `apply`.
4. Il récupère les sorties Terraform, prépare le ZIP du backend, déploie l’API sur App Service et vérifie `/health`.
5. Il compile le frontend avec `VITE_API_BASE_URL`, publie `dist` dans `$web` et vérifie que le site répond.

## 6. État distant et gestion des accès

L’état Terraform est stocké dans un conteneur Azure Blob privé. Notre poste local et GitHub Actions utilisent le même état. Terraform le verrouille pendant les opérations pour éviter les modifications concurrentes.

GitHub Actions utilise une identité Azure dédiée. OIDC lui permet de se connecter avec un jeton temporaire et les rôles RBAC définissent ses droits. Les fichiers d’état et les clés d’accès sont exclus du dépôt.

Nous avons créé le coffre Azure Key Vault avec Terraform, puis ajouté le secret fictif `moviematch-demo` avec Azure CLI et vérifié son statut dans le portail. Ce secret sert à démontrer le stockage dans Azure. L’application ne lit pas cette valeur.

## 7. Vérifier la configuration Terraform en local

Après avoir ouvert une session Azure et sélectionné l’abonnement du projet, lancer les commandes suivantes depuis la racine du dépôt :

```bash
export ARM_SUBSCRIPTION_ID="$(az account show --query id -o tsv)"

terraform -chdir=infra init
terraform -chdir=infra fmt -recursive -check
terraform -chdir=infra validate
terraform -chdir=infra plan
terraform -chdir=infra output
```

Ces commandes nécessitent les droits Azure appropriés sur l’infrastructure et le stockage de l’état distant.

## 8. Démonstration

Pour montrer le flux de bout en bout, nous avons modifié les tags du groupe de ressources dans `infra/main.tf`. Après le commit et le push sur `main`, nous avons suivi `Terraform Plan` et `Terraform Apply` dans GitHub Actions, puis vérifié les tags dans le portail Azure.

Pour tester l’application déployée, ouvrir le site, créer une room, choisir les genres du groupe et afficher les recommandations.

## 9. Liens

- [Application MovieMatch](https://stmoviematchdevc9ca.z55.web.core.windows.net/)
- [Documentation de l’API FastAPI](https://app-moviematch-dev-api.azurewebsites.net/docs)
- [Exécutions GitHub Actions](https://github.com/HibaFourati/MovieMatch-DevOps/actions)

Projet réalisé dans le cadre du module DevOps CI/CD & IaC du Mastère Intelligence Artificielle et Big Data à l’ESGI.
