function defineExtension(extension) {
	return {
		beforeSave: extension.beforeSave?.bind(extension) ?? (() => void 0),
		beforeDelete: extension.beforeDelete?.bind(extension) ?? (() => void 0),
		validate: extension.validate?.bind(extension) ?? (() => [])
	};
}

const name = (write) => (write.after ?? write.before)?.name;
const reject = (message) => ({ reject: [{ message }] });
const conflict = {
	code: "STUB_CONFLICT",
	message: "The stub has a conflict"
};
const kebab = (camel) => camel.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
const deep = (n) => deep(n + 1) + 1;
const { beforeSave, beforeDelete, validate } = defineExtension({
	beforeSave(write) {
		switch (name(write)) {
			case "change": return { change: { note: "set by the stub" } };
			case "reject": return { reject: [{
				field: "name",
				code: "STUB_REJECTED",
				message: "The stub rejects this record"
			}] };
			case "conflict": return { conflict };
			case "loop": for (;;);
			case "bomb": {
				const held = [];
				for (;;) held.push(new Array(65536).fill(1));
			}
			case "deep": return reject(String(deep(0)));
			case "trap": throw new Error("stub panic");
			case "bad-verdict": return { reject: [{
				field: "no_such_field",
				message: "At a field the collection lacks"
			}] };
			case "read": {
				const code = write.after?.code;
				try {
					return reject(`found ${kn.records.find(typeof code === "string" ? code : "", "", 10).length}`);
				} catch (error) {
					return reject(kebab(error.name));
				}
			}
			case "clock": return { change: { note: (/* @__PURE__ */ new Date()).toISOString() } };
			case "log":
				kn.log("debug", "stub debug");
				kn.log("info", "stub info");
				kn.log("warn", "stub warn");
				kn.log("error", "stub error");
				return { allow: true };
			case "net": try {
				fetch("http://127.0.0.1:9/");
				return reject("fetched");
			} catch (error) {
				return reject(error.name);
			}
			default: return;
		}
	},
	beforeDelete(write) {
		switch (name(write)) {
			case "keep": return { reject: [{
				code: "STUB_KEPT",
				message: "The stub keeps this record"
			}] };
			case "conflict": return { conflict };
			case "trap": throw new Error("stub panic");
			default: return { allow: true };
		}
	},
	validate(write) {
		return write.after?.code === "bad" ? [{
			field: "code",
			code: "STUB_BAD_CODE",
			message: "The code is bad"
		}] : [];
	}
});

export { beforeDelete, beforeSave, validate };