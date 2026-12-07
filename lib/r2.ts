import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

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
