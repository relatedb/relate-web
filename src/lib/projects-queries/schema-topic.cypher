// name: schema-topic :write
// The uniqueness constraint on a Topic's name. The refresh runs it first; repeating it is harmless.
CREATE CONSTRAINT topic_name IF NOT EXISTS FOR (p:Topic) REQUIRE p.name IS UNIQUE
