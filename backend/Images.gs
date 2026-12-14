function cloud_(op, params, file) {
  const secret = prop_("CLOUDINARY_API_SECRET"),
    cloud = prop_("CLOUDINARY_CLOUD_NAME");
  ensure_(
    secret && cloud && prop_("CLOUDINARY_API_KEY"),
    "Configurá Cloudinary en Apps Script",
  );
  const fields = Object.assign({}, params, {
    timestamp: String(Math.floor(Date.now() / 1000)),
  });
  const signed =
    Object.keys(fields)
      .sort()
      .map((k) => k + "=" + fields[k])
      .join("&") + secret;
  fields.signature = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    signed,
  )
    .map((b) => ("0" + ((b + 256) % 256).toString(16)).slice(-2))
    .join("");
  fields.api_key = prop_("CLOUDINARY_API_KEY");
  if (file) fields.file = file;
  const res = UrlFetchApp.fetch(
    "https://api.cloudinary.com/v1_1/" +
      encodeURIComponent(cloud) +
      "/image/" +
      op,
    { method: "post", payload: fields, muteHttpExceptions: true },
  );
  ensure_(res.getResponseCode() === 200, "Cloudinary rechazó la operación");
  return JSON.parse(res.getContentText());
}
function image_(db, p) {
  const b = barber_(db, p.barber),
    level = Number(p.level),
    id = b.id + "/" + level,
    old = db.get("image", id);
  ensure_(
    (month_(p.month)>=nowLocal_().slice(0,7)?attainableLevels_(rules_(db,p.month),targets_(db,b.id,p.month)):levels_(rules_(db,p.month))).includes(level),
    "Nivel inválido",
  );
  if (!p.file) {
    if (old?.publicId)
      cloud_("destroy", { public_id: old.publicId, invalidate: "true" });
    db.put("image", id, { barber: b.id, level, url: "" });
    return;
  }
  const m = String(p.file).match(
    /^data:image\/(png|jpeg|webp);base64,([a-zA-Z0-9+/=]+)$/,
  );
  ensure_(m && m[2].length <= 2796204, "Usá JPEG, PNG o WebP de hasta 2 MB");
  const bytes = Utilities.base64Decode(m[2]),
    prefix = bytes.slice(0, 12).map((b) => (b + 256) % 256);
  const format =
    prefix[0] === 255 && prefix[1] === 216
      ? "jpeg"
      : prefix.slice(0, 8).join(",") === "137,80,78,71,13,10,26,10"
        ? "png"
        : String.fromCharCode(...prefix.slice(0, 4), ...prefix.slice(8, 12)) ===
            "RIFFWEBP"
          ? "webp"
          : "";
  ensure_(format === m[1] && bytes.length <= 2097152, "Imagen inválida");
  const publicId = "nub-control/" + b.id + "/nivel-" + level;
  const asset = cloud_(
    "upload",
    { public_id: publicId, overwrite: "true", invalidate: "true" },
    Utilities.newBlob(bytes, "image/" + format, "foto." + format),
  );
  db.put("image", id, {
    barber: b.id,
    level,
    publicId,
    url: asset.secure_url.replace(
      "/upload/",
      "/upload/c_fill,w_360,h_360,q_auto,f_auto/",
    ),
  });
}
