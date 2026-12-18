// name: schema-category :write
// The uniqueness constraint on a Category's id. The refresh runs it first; repeating it is harmless.
CREATE CONSTRAINT category_id IF NOT EXISTS FOR (p:Category) REQUIRE p.id IS UNIQUE
