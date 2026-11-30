import { z } from "zod";
import {
	contractStatusEnum,
	transactionStatusEnum,
	transactionTypeEnum,
} from "#/orm/schema.ts";

export const uuidSchema = z.string().uuid("Invalid identifier.");

export const contractStatusSchema = z.enum(contractStatusEnum.enumValues);
export const transactionTypeSchema = z.enum(transactionTypeEnum.enumValues);
export const transactionStatusSchema = z.enum(transactionStatusEnum.enumValues);
