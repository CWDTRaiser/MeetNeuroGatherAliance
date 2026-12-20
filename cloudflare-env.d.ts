declare namespace Cloudflare {
  interface Env {
    GAME_OWNER_EMAIL?: string;
    PLATE_KEY?: string;
    DB?: D1Database;
    BUCKET?: R2Bucket;
  }
}
