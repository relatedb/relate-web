// name: schema-language :write
// The uniqueness constraint on a Language's name. The refresh runs it first; repeating it is harmless.
CREATE CONSTRAINT language_name IF NOT EXISTS FOR (p:Language) REQUIRE p.name IS UNIQUE
