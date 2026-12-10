// name: schema-project :write
// The uniqueness constraint on a Project's fullName. The refresh runs it first; repeating it is harmless.
CREATE CONSTRAINT project_full_name IF NOT EXISTS FOR (p:Project) REQUIRE p.fullName IS UNIQUE
