CREATE UNIQUE INDEX "publications_edition_position_unique"
ON "publications" USING btree ("edition_date", "position");
