import { sqliteTable, text, integer } from "drizzle-orm/sqlite-core";
export const saves = sqliteTable("saves", {
  owner: text("owner").primaryKey(),
  revision: integer("revision").notNull(),
  objectKey: text("object_key").notNull(),
  updated: integer("updated").notNull(),
});
