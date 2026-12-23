.PHONY: install dev build lint typecheck test check clean

install:
	npm install

dev:
	npm run dev

build:
	npm run build

lint:
	npm run lint

typecheck:
	npm run typecheck

test:
	npm test

check:
	npm run check

clean:
	rm -rf .next out coverage
