const appDatabase = process.env.MONGO_APP_DATABASE || "VG-DB";
const appUsername = process.env.MONGO_APP_USERNAME || "vg_carddir_app";
const appPassword = process.env.MONGO_APP_PASSWORD || "app-password-change-me";

db = db.getSiblingDB(appDatabase);

db.createUser({
  user: appUsername,
  pwd: appPassword,
  roles: [{ role: "readWrite", db: appDatabase }],
});
