// name: schema-award :write
// The uniqueness constraint on an Award's id. The refresh runs it first; repeating it is harmless.
CREATE CONSTRAINT award_id IF NOT EXISTS FOR (a:Award) REQUIRE a.id IS UNIQUE
