import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { createHash } from "node:crypto";
import { BUILDING_PHOTO_PREFIX, BUILDING_PHOTO_LIMIT } from "@/lib/building-photos";

export interface UploadedR2Document {
  key: string;
  url: string;
  fileName: string;
  contentType: string;
  size: number;
  uploadedAt: string;
}

function getR2Config() {
  const rawApi = process.env.S3_CLOUDFLARE_API?.trim();
  const accessKeyId = process.env.ACCESS_ID?.trim();
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim();
  const rawPublicUrl = process.env.CLOUDFLARE_DEVELOPMENT_URL?.trim();

  if (!rawApi || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "Missing Cloudflare R2 environment variables (S3_CLOUDFLARE_API, ACCESS_ID, S3_SECRET_ACCESS_KEY)."
    );
  }

  const parsed = new URL(rawApi);
  const endpoint = parsed.origin;
  const bucket = parsed.pathname.replace(/^\/+|\/+$/g, "") || "istr";
  const publicBaseUrl = rawPublicUrl
    ? /^https?:\/\//i.test(rawPublicUrl)
      ? rawPublicUrl.replace(/\/+$/, "")
      : `https://${rawPublicUrl.replace(/\/+$/, "")}`
    : `${endpoint}/${bucket}`;

  return { endpoint, bucket, accessKeyId, secretAccessKey, publicBaseUrl };
}

let cachedS3: S3Client | null = null;

function getS3Client(): S3Client {
  if (cachedS3) return cachedS3;
  const { endpoint, accessKeyId, secretAccessKey } = getR2Config();
  cachedS3 = new S3Client({
    region: "auto",
    endpoint,
    forcePathStyle: true,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });
  return cachedS3;
}

export async function uploadFileToR2(params: {
  applicantId: string;
  docKey: string;
  file: File;
}): Promise<UploadedR2Document> {
  const { bucket, publicBaseUrl } = getR2Config();
  const client = getS3Client();

  const safeName = params.file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const objectKey = `applicants/${params.applicantId}/${params.docKey}_${Date.now()}_${safeName}`;
  const arrayBuffer = await params.file.arrayBuffer();
  const contentType = params.file.type || "application/octet-stream";

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: objectKey,
      Body: Buffer.from(arrayBuffer),
      ContentType: contentType,
    })
  );

  return {
    key: objectKey,
    url: `${publicBaseUrl}/${objectKey}`,
    fileName: params.file.name,
    contentType,
    size: params.file.size,
    uploadedAt: new Date().toISOString(),
  };
}

export function getR2PublicMeta() {
  const { bucket, endpoint, publicBaseUrl } = getR2Config();
  return { bucket, endpoint, publicBaseUrl };
}

export function buildingPhotoUrl(key: unknown) {
  if (typeof key !== "string" || !key.startsWith(BUILDING_PHOTO_PREFIX) ||
      !/^[a-z0-9-]+\.(?:jpg|png|webp)$/.test(key.slice(BUILDING_PHOTO_PREFIX.length))) return null;
  return `${getR2Config().publicBaseUrl}/${key}`;
}

export async function uploadBuildingPhoto(file: File) {
  if (!file.size || file.size > BUILDING_PHOTO_LIMIT) return null;
  const buffer = Buffer.from(await file.arrayBuffer());
  const isPng = buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const isJpeg = buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
  const isWebp = buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
  const extension = isJpeg ? "jpg" : isPng ? "png" : isWebp ? "webp" : null;
  if (!extension) return null;

  const hash = createHash("sha256").update(buffer).digest("hex");
  const key = `${BUILDING_PHOTO_PREFIX}${hash}.${extension}`;
  await getS3Client().send(new PutObjectCommand({
    Bucket: getR2Config().bucket,
    Key: key,
    Body: buffer,
    ContentType: `image/${isJpeg ? "jpeg" : extension}`,
    CacheControl: "public, max-age=31536000, immutable",
  }));
  return key;
}
