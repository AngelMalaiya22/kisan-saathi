# ---------- NOTEBOOK CELL 1: a small background sample for the explanations ----------
# Paste at the END of your 04_ModelTraining notebook (where X_train and y_train exist) and run once.
import os
os.makedirs("deploy_artifacts", exist_ok=True)

idx = y_train.groupby(y_train).sample(n=1, random_state=42).index     # one row from every crop = 57 rows
background = X_train.loc[idx]
background.to_csv("deploy_artifacts/background.csv", index=False)
print("background rows:", background.shape)


# ---------- NOTEBOOK CELL 2: what each crop needs (used for fertilizer advice next) ----------
import pandas as pd
raw = pd.read_csv("Crop_recommendation_dataset.csv")
cols = ["pH", "SOIL_PH_HIGH", "Temperature", "MAX_TEMP", "Humidity", "RELATIVE_HUMIDITY_MAX",
        "N", "N_MAX", "P", "P_MAX", "K", "K_MAX", "WATERREQUIRED", "WATERREQUIRED_MAX",
        "CROPDURATION", "CROPDURATION_MAX"]
profiles = raw.groupby("Crop")[cols].mean().round(2)
profiles.to_csv("deploy_artifacts/crop_profiles.csv")
print(profiles.head(10))
