CREATE TYPE "EventCategory" AS ENUM (
    'music',
    'technology',
    'sports',
    'education',
    'community',
    'arts'
);

ALTER TABLE "Event"
ADD COLUMN "category" "EventCategory" NOT NULL DEFAULT 'community';

CREATE INDEX "Event_category_idx" ON "Event"("category");
