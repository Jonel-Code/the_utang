import { createServerFn } from "@tanstack/react-start";
import {
	type CreateUserInput,
	type UpdateUserInput,
	userService,
} from "../services/user.service.ts";

export const listUsersFn = createServerFn({ method: "GET" }).handler(() =>
	userService.list(),
);

export const getUserFn = createServerFn({ method: "GET" })
	.validator((data: { id: string }) => data)
	.handler(({ data }) => userService.getById(data.id));

export const createUserFn = createServerFn({ method: "POST" })
	.validator((data: CreateUserInput) => data)
	.handler(({ data }) => userService.create(data));

export const updateUserFn = createServerFn({ method: "POST" })
	.validator((data: { id: string; patch: UpdateUserInput }) => data)
	.handler(({ data }) => userService.update(data.id, data.patch));

export const deleteUserFn = createServerFn({ method: "POST" })
	.validator((data: { id: string }) => data)
	.handler(({ data }) => userService.remove(data.id));
