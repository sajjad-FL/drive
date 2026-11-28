import type { ObjectStorage, StorageBucket } from "./r2.js";

export class MemoryObjectStorage implements ObjectStorage {
  readonly objects = new Map<string, { contentType: string; body: Buffer }>();
  readonly corsOrigins: string[][] = [];

  async presignPut(input: {
    bucket: StorageBucket;
    key: string;
    contentType: string;
    contentLength: number;
    expiresIn: number;
  }): Promise<string> {
    return `https://signed.example.r2.cloudflarestorage.com/${input.key}?X-Amz-Expires=${input.expiresIn}&X-Amz-SignedHeaders=content-type`;
  }

  async presignGet(
    key: string,
    expiresIn: number,
    bucket: StorageBucket = "private",
  ): Promise<string> {
    const object = this.objects.get(this.id(bucket, key));
    const fallback = bucket === "public" ? "image/jpeg" : "application/octet-stream";
    const type = encodeURIComponent(object?.contentType || fallback);
    return `https://signed.example.r2.cloudflarestorage.com/${bucket}/${key}?X-Amz-Expires=${expiresIn}&response-content-type=${type}`;
  }

  async head(bucket: StorageBucket, key: string) {
    const object = this.objects.get(this.id(bucket, key));
    if (!object) return null;
    return { contentType: object.contentType, contentLength: object.body.length };
  }

  async read(bucket: StorageBucket, key: string): Promise<Buffer> {
    const object = this.objects.get(this.id(bucket, key));
    if (!object) throw new Error("Missing object");
    return object.body;
  }

  async write(bucket: StorageBucket, key: string, body: Buffer, contentType: string) {
    this.objects.set(this.id(bucket, key), { body, contentType });
  }

  async remove(bucket: StorageBucket, key: string) {
    this.objects.delete(this.id(bucket, key));
  }

  async applyCors(origins: readonly string[]) {
    this.corsOrigins.push([...origins]);
  }

  private id(bucket: StorageBucket, key: string): string {
    return `${bucket}:${key}`;
  }
}
