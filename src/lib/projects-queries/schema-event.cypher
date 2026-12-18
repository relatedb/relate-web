// name: schema-event :write
// The uniqueness constraint on an Event's id. The refresh runs it first; repeating it is harmless.
CREATE CONSTRAINT event_id IF NOT EXISTS FOR (e:Event) REQUIRE e.id IS UNIQUE
