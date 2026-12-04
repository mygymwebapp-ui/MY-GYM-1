#!/bin/bash
# Run in Google Cloud Shell inside the mygym folder:  bash deploy.sh
read -p "Choose an admin password (6+ characters): " PASS
gcloud config set project my-gym-14f9c
gcloud services enable run.googleapis.com firestore.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
gcloud run deploy mygym --source . --region asia-south1 --allow-unauthenticated \
  --set-env-vars "ADMIN_PASSWORD=$PASS,ADMIN_EMAIL=mygymwebapp@gmail.com"
echo; echo "Open the Service URL above. Login: admin (or mygymwebapp@gmail.com) + your password."
