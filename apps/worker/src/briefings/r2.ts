import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';

interface R2Config {
  accountId: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
}

export function createBriefingStorage(config: R2Config) {
  if (!/^[a-f0-9]{32}$/i.test(config.accountId)) {
    throw new Error('R2_ACCOUNT_ID must be a Cloudflare account ID.');
  }
  const client = new S3Client({
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    region: 'auto',
    forcePathStyle: true,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });

  return {
    async upload(objectKey: string, media: Buffer) {
      try {
        await client.send(
          new PutObjectCommand({
            Bucket: config.bucket,
            Key: objectKey,
            Body: media,
            ContentType: 'video/mp4',
            IfNoneMatch: '*',
          }),
          { abortSignal: AbortSignal.timeout(30_000) },
        );
      } catch (error) {
        // A retry may find that the immutable object already arrived.
        if (!(
          error instanceof S3ServiceException &&
          error.$metadata.httpStatusCode === 412
        )) {
          throw error;
        }
      }
    },
    async delete(objectKey: string) {
      await client.send(
        new DeleteObjectCommand({ Bucket: config.bucket, Key: objectKey }),
        { abortSignal: AbortSignal.timeout(30_000) },
      );
    },
    close() {
      client.destroy();
    },
  };
}
