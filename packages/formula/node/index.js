import { readFile } from "node:fs/promises";
import { URL } from "node:url";
// packages/formula/src/types.ts
var compiledBrand = Symbol("kn.formula.compiled");
/** Internal transport-independent handle construction. No numeric handle is exposed. */
function opaqueCompiled(properties) {
	return Object.freeze({
		...properties,
		[compiledBrand]: true
	});
}
// packages/formula/src/engine.ts
/** Structured formula failure. Runtime diagnostics contain no record values. */
var FormulaError = class extends Error {
	code;
	position;
	constructor(diagnostic) {
		super(diagnostic.message);
		this.name = "FormulaError";
		this.code = diagnostic.code;
		if (diagnostic.position !== void 0) this.position = diagnostic.position;
	}
	toJSON() {
		return {
			code: this.code,
			message: this.message,
			...this.position === void 0 ? {} : { position: this.position }
		};
	}
};
var codes = /* @__PURE__ */ new Set([
	"SYNTAX",
	"UNKNOWN_FIELD",
	"UNKNOWN_FUNCTION",
	"ARITY",
	"TYPE",
	"RETURN_TYPE",
	"CYCLE",
	"LIMIT",
	"DIVISION_BY_ZERO",
	"OVERFLOW",
	"INVALID_REGEX",
	"INVALID_DATE",
	"DEPENDENCY_ERROR"
]);
function failure(message, code = "TYPE") {
	return new FormulaError({
		code,
		message
	});
}
function response(text) {
	try {
		const result = JSON.parse(text);
		if (result?.ok === true) return result.value;
		const diagnostic = result?.error;
		if (result?.ok === false && codes.has(diagnostic?.code) && typeof diagnostic.message === "string") throw new FormulaError(diagnostic);
	} catch (error) {
		if (error instanceof FormulaError) throw error;
	}
	throw failure("Invalid formula engine response");
}
function guarded(operation) {
	try {
		return operation();
	} catch (error) {
		if (error instanceof FormulaError) throw error;
		throw failure("Formula engine operation failed");
	}
}
var defaults = Object.freeze({
	maxExpressionBytes: 65536,
	maxNesting: 512,
	maxEvaluationSteps: 1e6,
	maxOutputBytes: 1048576
});
function effectiveLimits(options = {}) {
	const limits = {
		...defaults,
		...options.limits
	};
	const maxima = {
		maxExpressionBytes: 1048576,
		maxNesting: 512,
		maxEvaluationSteps: 1e7,
		maxOutputBytes: 16777216
	};
	for (const [key, value] of Object.entries(limits)) {
		if (!Object.hasOwn(maxima, key)) throw failure("Unknown formula limit");
		if (!Number.isInteger(value) || value < 1 || value > maxima[key]) throw failure("Formula resource limit exceeded", "LIMIT");
	}
	return Object.freeze(limits);
}
function explicitEnvironment(environment) {
	const now = Object.getOwnPropertyDescriptor(environment, "now");
	const tz = Object.getOwnPropertyDescriptor(environment, "tz");
	if (!now || !tz || !Object.hasOwn(now, "value") || !Object.hasOwn(tz, "value") || typeof now.value !== "string" || typeof tz.value !== "string") throw failure("An explicit formula clock and time zone are required");
	return JSON.stringify({
		now: now.value,
		tz: tz.value
	});
}
function createEngine(transport, limits) {
	const handles = /* @__PURE__ */ new WeakMap();
	const encodedLimits = JSON.stringify(limits);
	const metadata = Object.freeze(JSON.parse(transport.metadata()));
	let closed = false;
	let running = false;
	const active = () => {
		if (closed) throw failure("Formula engine is disposed");
	};
	const operation = (work) => {
		active();
		if (running) throw failure("Formula engine operation is active");
		running = true;
		try {
			return guarded(work);
		} finally {
			running = false;
		}
	};
	const handle = (compiled) => {
		active();
		const identifier = handles.get(compiled);
		if (identifier === void 0) throw failure("Invalid, foreign or disposed formula handle");
		return identifier;
	};
	const schema = (value) => JSON.stringify(value ?? null);
	return Object.freeze({
		metadata,
		limits,
		compile(expression, fieldSchema) {
			return operation(() => {
				active();
				if (typeof expression !== "string") throw failure("Formula expression must be text");
				const result = response(transport.compile(expression, schema(fieldSchema), encodedLimits));
				const compiled = opaqueCompiled({
					inferredType: result.inferredType,
					nullable: result.nullable,
					fieldRefs: Object.freeze([...result.fieldRefs]),
					dispose() {
						if (running) throw failure("Formula engine operation is active");
						const identifier = handles.get(compiled);
						if (identifier !== void 0 && !closed) transport.dispose(identifier);
						handles.delete(compiled);
					}
				});
				handles.set(compiled, result.handle);
				return compiled;
			});
		},
		check(expression, fieldSchema) {
			return operation(() => {
				active();
				return response(transport.check(expression, schema(fieldSchema), encodedLimits));
			});
		},
		extractFieldRefs(expression) {
			return operation(() => {
				active();
				return Object.freeze(response(transport.extractFieldRefs(expression, encodedLimits)));
			});
		},
		evaluate(compiled, values, environment) {
			return operation(() => response(transport.evaluateObject(handle(compiled), values, explicitEnvironment(environment), encodedLimits)));
		},
		evaluateBoolean(compiled, values, environment) {
			return operation(() => response(transport.evaluateBooleanObject(handle(compiled), values, explicitEnvironment(environment), encodedLimits)));
		},
		evaluateMany(compiled, values, environment) {
			return operation(() => {
				const identifier = handle(compiled);
				const captured = explicitEnvironment(environment);
				if (!Array.isArray(values)) throw failure("Formula batch values must be an array");
				const length = Object.getOwnPropertyDescriptor(values, "length")?.value;
				if (!Number.isInteger(length) || length < 0) throw failure("Formula batch values must be an array");
				const results = [];
				for (let index = 0; index < length; index += 1) try {
					const descriptor = Object.getOwnPropertyDescriptor(values, String(index));
					if (!descriptor || !Object.hasOwn(descriptor, "value")) throw failure("Formula batch rows must be own data properties");
					results.push({ value: guarded(() => response(transport.evaluateObject(identifier, descriptor.value, captured, encodedLimits))) });
				} catch (error) {
					results.push({
						value: null,
						error: error instanceof FormulaError ? error.toJSON() : failure("Formula engine operation failed").toJSON()
					});
				}
				return results;
			});
		},
		dispose() {
			if (running) throw failure("Formula engine operation is active");
			if (!closed) {
				closed = true;
				transport.free();
			}
		}
	});
}
// packages/formula/src/diagnostics.ts
function fixedDiagnostics(transport) {
	try {
		const report = JSON.parse(transport.selfTest());
		if (typeof report.passed !== "boolean" || report.files.length !== 4 || report.diagnostics.length > 32 || report.diagnostics.some((message) => [...message].length > 512)) throw failure("Invalid formula diagnostic report");
		return report;
	} catch {
		throw failure("Formula diagnostic execution failed");
	} finally {
		transport.free();
	}
}
var manifest_default = {
	sourceCommit: "c2822a14c2fd00a645e62150ee7d2a8de6f7f3f1",
	engineVersion: "1.0.0",
	tzdbVersion: "2026e",
	rustc: "rustc 1.99.1 (58cf8f9c3 2026-10-13)",
	wasmBindgen: "wasm-bindgen 0.2.130",
	files: {
		"core_formula_wasm.d.ts": "4659bd3d297ce0626a63c46a5d42757e731c5dfdab94a1ffc58b8b9331551a6c",
		"core_formula_wasm.js": "7aabd218a1a4338b9915b601c673679c9f29835b2305187f3368ad9ed4f0a691",
		"core_formula_wasm_bg.wasm": "70dd85871496743cacbe0db619f19faa843c3ac9313d9206ad9b4a91347d2a37",
		"core_formula_wasm_bg.wasm.d.ts": "8c02eab23e4709f7055974b8dcc94b05ea768df1f1c08bd161d2825e8aa4bec2"
	},
	wasmBytes: 2581561,
	totalVectors: 365
};
// packages/formula/src/transport.ts
/** Load only on explicit initialization; importing @kn/formula does not fetch/compile WASM. */
async function loadTransport(bytes) {
	const module = await import("../wasm/core_formula_wasm.js");
	await module.default(bytes === void 0 ? {} : { module_or_path: bytes.slice() });
	const transport = new module.FormulaRuntime();
	const metadata = JSON.parse(transport.metadata());
	if (metadata.engineVersion !== manifest_default.engineVersion || metadata.tzdbVersion !== manifest_default.tzdbVersion) {
		transport.free();
		throw failure("Formula engine version does not match its package");
	}
	return transport;
}
// packages/formula/src/node.ts
/** Node 24 initialization reads the packaged WASM bytes without a DOM or React dependency. */
async function initializeFormula(options) {
	try {
		const limits = effectiveLimits(options);
		return createEngine(await loadTransport(await readFile(new URL("../wasm/core_formula_wasm_bg.wasm", import.meta.url))), limits);
	} catch (error) {
		if (error instanceof FormulaError) throw error;
		throw failure("Formula engine initialization failed");
	}
}
/** Run on a fresh process/module for exact-artifact proof; existing user state is untouched. */
async function runFormulaDiagnostics() {
	return fixedDiagnostics(await loadTransport(await readFile(new URL("../wasm/core_formula_wasm_bg.wasm", import.meta.url))));
}
export { FormulaError, initializeFormula, runFormulaDiagnostics };
