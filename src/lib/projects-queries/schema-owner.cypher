// name: schema-owner :write
// The uniqueness constraint on a Owner's login. The refresh runs it first; repeating it is harmless.
CREATE CONSTRAINT owner_login IF NOT EXISTS FOR (p:Owner) REQUIRE p.login IS UNIQUE
