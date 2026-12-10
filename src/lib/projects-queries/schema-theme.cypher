// name: schema-theme :write
// The uniqueness constraint on a Theme's id. The refresh runs it first; repeating it is harmless.
CREATE CONSTRAINT theme_id IF NOT EXISTS FOR (p:Theme) REQUIRE p.id IS UNIQUE
