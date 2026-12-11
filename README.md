# MovieMatch — Projet DevOps CI/CD & IaC

## 1. Présentation du projet

MovieMatch est une application de recommandation de films pour
les groupes, utilisant les données MovieLens.

L'objectif du projet DevOps est de concevoir une infrastructure
Azure avec Terraform et d'automatiser le déploiement de
l'infrastructure et de l'application avec GitHub Actions.

## 2. Technologies utilisées

| Technologie | Rôle |
|---|---|
| Azure App Service | Hébergement du backend FastAPI |
| Azure Blob Storage | Hébergement du frontend React |
| Azure Storage | Stockage distant du Terraform State |
| Terraform | Infrastructure as Code |
| Git et GitHub | Versionnement et collaboration |
| GitHub Actions | Intégration et déploiement continus |
| Python / FastAPI | API de recommandation |
| React / TypeScript | Interface utilisateur |
| MovieLens | Données de recommandation |

## 3. Architecture

```mermaid
flowchart TD
    G[GitHub] --> P[GitHub Actions]
    P --> T[Terraform]
    T <--> S[Azure Storage - Remote State]
    T --> A[Azure App Service]
    T --> B[Azure Blob Storage]
    P -->|Déploiement backend| A
    P -->|Déploiement frontend| B
    U[Utilisateur] --> B
    U -->|Requêtes API depuis React| A
    A --> D[Données MovieLens]
```

Le frontend est hébergé sur Azure Blob Storage avec
l'option Static Website.

Le backend FastAPI est hébergé sur Azure App Service
avec un plan Linux F1.

Les services applicatifs sont déployés en Denmark East,
une région autorisée par l'abonnement Azure for Students.

## 4. Structure du projet

- `frontend/` : interface React
- `backend/` : API FastAPI et tests Python
- `data/` : documentation des données MovieLens
- `analysis/` : exploration des données
- `infra/` : configuration Terraform
- `.github/workflows/devops-azure.yml` : pipeline CI/CD

### Organisation Terraform

| Fichier | Rôle |
|---|---|
| providers.tf | Configuration du provider AzureRM |
| main.tf | Groupe de ressources Azure |
| app_service.tf | Infrastructure du backend |
| storage.tf | Infrastructure du frontend |
| variables.tf | Paramètres de l'infrastructure |
| outputs.tf | Informations des ressources déployées |
| backend.tf | Configuration de l'état distant |
| .terraform.lock.hcl | Versions des providers |

## 5. Pipeline CI/CD

La pipeline GitHub Actions se déclenche automatiquement
lors d'un push sur la branche `main`.

### Intégration continue (CI)

- Installation des dépendances Python.
- Téléchargement du dataset MovieLens.
- Tests des recommandations individuelles et collectives.
- Vérification du format Terraform.
- Validation et planification Terraform.

### Déploiement continu (CD)

- Application du plan Terraform.
- Récupération des outputs Terraform.
- Création du package du backend.
- Déploiement et vérification de l'API FastAPI.
- Compilation du frontend React.
- Publication et vérification du frontend.

## 6. Gestion de l'état et sécurité

L'état Terraform est conservé dans un conteneur Azure Blob
privé afin de permettre son partage et son verrouillage.

GitHub Actions utilise une identité Azure dédiée avec
l'authentification OIDC et des autorisations RBAC.

Les fichiers tfstate et les clés d'accès ne sont pas
versionnés dans Git.

## 7. Commandes Terraform

Depuis la racine du projet :

```bash
export ARM_SUBSCRIPTION_ID=$(az account show --query id -o tsv)

terraform -chdir=infra init
terraform -chdir=infra fmt -recursive -check
terraform -chdir=infra validate
terraform -chdir=infra plan
terraform -chdir=infra output
```

L'exécution de ces commandes nécessite une connexion Azure
et les permissions appropriées sur l'infrastructure
et le Remote State.

Le déploiement est automatisé par GitHub Actions.

## 8. Démonstration

Une modification des tags du groupe de ressources Terraform
permet de démontrer le fonctionnement de la pipeline.

1. Modifier le code Terraform.
2. Effectuer un commit et un push sur GitHub.
3. Observer le déclenchement de la pipeline.
4. Vérifier Terraform Plan et Apply.
5. Vérifier la modification sur le portail Azure.
6. Tester l'application MovieMatch.

## 9. Application déployée

- Frontend : https://stmoviematchdevc9ca.z55.web.core.windows.net/
- API : https://app-moviematch-dev-api.azurewebsites.net/docs
- Pipeline : https://github.com/HibaFourati/MovieMatch-DevOps/actions

Projet réalisé dans le cadre du module DevOps CI/CD & IaC
du Mastère Intelligence Artificielle et Big Data à l'ESGI.
