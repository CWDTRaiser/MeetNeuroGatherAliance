CREATE TABLE `saves` (
	`owner` text PRIMARY KEY NOT NULL,
	`revision` integer NOT NULL,
	`object_key` text NOT NULL,
	`updated` integer NOT NULL
);
