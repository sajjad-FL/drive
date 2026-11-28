import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutBucketCorsCommand,
  PutObjectCommand,
  S3Client,
  type CORSRule,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { Env } from "../config/env.js";

export type StorageBucket = "private" | "public";

export interface ObjectStorage {
  presignPut(input: {
    bucket: StorageBucket;
    key: string;
    contentType: string;
    contentLength: number;
    expiresIn: number;
  }): Promise<string>;
  presignGet(key: string, expiresIn: number, bucket?: StorageBucket): Promise<string>;
  head(
    bucket: StorageBucket,
    key: string,
  ): Promise<{ contentType: string; contentLength: number } | null>;
  read(bucket: StorageBucket, key: string): Promise<Buffer>;
  write(
    bucket: StorageBucket,
    key: string,
    body: Buffer,
    contentType: string,
  ): Promise<void>;
  remove(bucket: StorageBucket, key: string): Promise<void>;
  applyCors(origins: readonly string[]): Promise<void>;
}

export function bucketCorsRules(origins: readonly string[]): CORSRule[] {
  if (origins.length === 0) throw new Error("At least one web origin is required");
  if (origins.some((origin) => origin === "*")) {
    throw new Error("Storage CORS cannot allow every origin");
  }
  return [
    {
      AllowedOrigins: [...origins],
      AllowedMethods: ["GET", "PUT", "HEAD"],
      AllowedHeaders: ["content-type", "content-length"],
      ExposeHeaders: ["ETag"],
      MaxAgeSeconds: 300,
    },
  ];
}

export function createR2Storage(env: Env): ObjectStorage {
  const client = new S3Client({
    region: "auto",
    endpoint: env.R2_ENDPOINT,
    credentials: {
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
    },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  const buckets = {
    private: env.R2_PRIVATE_BUCKET,
    public: env.R2_PUBLIC_BUCKET,
  };

  return {
    async presignPut(input) {
      return getSignedUrl(
        client,
        new PutObjectCommand({
          Bucket: buckets[input.bucket],
          Key: input.key,
          ContentType: input.contentType,
          ContentLength: input.contentLength,
        }),
        {
          expiresIn: input.expiresIn,
          signableHeaders: new Set(["content-type", "content-length"]),
        },
      );
    },
    async presignGet(key, expiresIn, bucket = "private") {
      const stored = bucket === "private" ? await this.head("private", key) : null;
      return getSignedUrl(
        client,
        new GetObjectCommand({
          Bucket: buckets[bucket],
          Key: key,
          ResponseContentType:
            bucket === "public" ? "image/jpeg" : responseContentType(stored?.contentType),
        }),
        { expiresIn },
      );
    },
    async head(bucket, key) {
      try {
        const result = await client.send(
          new HeadObjectCommand({ Bucket: buckets[bucket], Key: key }),
        );
        return {
          contentType: result.ContentType ?? "",
          contentLength: result.ContentLength ?? 0,
        };
      } catch (error: unknown) {
        if (isMissing(error)) return null;
        throw error;
      }
    },
    async read(bucket, key) {
      const result = await client.send(
        new GetObjectCommand({ Bucket: buckets[bucket], Key: key }),
      );
      const bytes = await result.Body?.transformToByteArray();
      if (!bytes) throw new Error("Empty storage object");
      return Buffer.from(bytes);
    },
    async write(bucket, key, body, contentType) {
      await client.send(
        new PutObjectCommand({
          Bucket: buckets[bucket],
          Key: key,
          Body: body,
          ContentType: contentType,
        }),
      );
    },
    async remove(bucket, key) {
      await client.send(new DeleteObjectCommand({ Bucket: buckets[bucket], Key: key }));
    },
    async applyCors(origins) {
      const CORSRules = bucketCorsRules(origins);
      await client.send(
        new PutBucketCorsCommand({
          Bucket: buckets.private,
          CORSConfiguration: { CORSRules },
        }),
      );
      await client.send(
        new PutBucketCorsCommand({
          Bucket: buckets.public,
          CORSConfiguration: { CORSRules },
        }),
      );
    },
  };
}

export function responseContentType(stored: string | undefined): string {
  const type = stored?.split(";", 1)[0]?.trim() ?? "";
  return type === "" ? "application/octet-stream" : type;
}

function isMissing(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const record = error as { name?: string; $metadata?: { httpStatusCode?: number } };
  return record.name === "NotFound" || record.$metadata?.httpStatusCode === 404;
}
