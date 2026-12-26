/**
 * GENERATED from WorkshopAPI src/Models/ClientModels/Enums.cs (and ProcessType in
 * GameState/ClientProcess.cs) - do not edit by hand.
 * Regenerate: npm run gen:enums (in packages/sdk), then commit this file.
 */

export const EntityStatus = { Draft: 1, Active: 2, Deleted: 3, Completed: 4, Awarded: 5, Failed: 6, Paused: 7, Cancelled: 8, Reactivated: 9 } as const;
export type EntityStatus = (typeof EntityStatus)[keyof typeof EntityStatus];

export const ProcessType = { IsWorkflow: 0, IsTransfer: 1, IsTurnBased: 4, IsRealTime: 5, IsCharAssignment: 6 } as const;
export type ProcessType = (typeof ProcessType)[keyof typeof ProcessType];

export const WorkflowType = { Pickup: 0, Drop: 11, Travel: 8, Manage: 9, Open: 1, Buy: 2, Craft: 3, Produce: 4, Sell: 6, Harvest: 7, Build: 10, Upgrade: 15, Destroy: 16, PlayStory: 17, Modify: 5, Complete: 12, Learn: 13, Research: 14, Fire: 20, Hire: 21, HandleEvent: 30, ProcessAwards: 31, Agro: 40, EnemyDefeated: 41, PlayerDefeated: 42, CombatMove: 43, Attack: 44, Flee: 45 } as const;
export type WorkflowType = (typeof WorkflowType)[keyof typeof WorkflowType];

export const SpecType = { InputResource: 1, OptionalInputResource: 50, ReqSkill: 2, ReqResearch: 3, OutputResource: 7, OutputResourceWeighted: 52, RscConditionalOutput: 53, DoNothing: 54, OutputResourceOnDeath: 8, ConvertInToOutput: 9, ReqGearAttr: 4, ReqCharAttr: 5, ReqTargetAttr: 6, ModTargetAttr: 11, ModGearAttr: 12, ModCharAttr: 14, ModSkillAttr: 15, ModLocationAttr: 16, ModStatCarrierAttr: 17, EventTrigger: 30, SendTo: 40, DestroySelf: 51 } as const;
export type SpecType = (typeof SpecType)[keyof typeof SpecType];

export const WhichInventory = { Default: 1, Player: 2, Location: 3, BothLocationFirst: 4, BothPlayerFirst: 5 } as const;
export type WhichInventory = (typeof WhichInventory)[keyof typeof WhichInventory];

export const ResourceType = { Tracking: 0, Currency: 1, Material: 20, Token: 21, Chest: 22, Interactable: 23, Navigation: 24, Factory: 2, Gear: 3, Powerup: 19, Skill: 4, Level: 5, LootBox: 6, Character: 7, Npc: 8, Enemy: 9, Recipe: 10, Harvestable: 12, Location: 13, Quest: 14, Achievement: 11, Collectible: 15, Lore: 16, Research: 17, CharacterClass: 18, MenuTravel: 50, MenuJournal: 51, MenuPlayerIcon: 52, MenuPlayerInventory: 53, MenuShop: 54, MenuCrafting: 55, MenuMarket: 56, MenuBuild: 57, MenuStartOver: 58, MenuJournalTabQuests: 60, MenuJournalTabResearch: 61, MenuJournalTabAchievements: 62, MenuJournalTabCollection: 63, MenuJournalTabStory: 64, MenuPlayerTabInventory: 70, MenuPlayerTabCrafting: 71, MenuPlayerTabSkills: 72, MenuPlayerTabStats: 73, MenuShopTabBuy: 80, MenuShopTabSell: 81, Hours: 99 } as const;
export type ResourceType = (typeof ResourceType)[keyof typeof ResourceType];

export const SysTriggerType = { None: 0, EitherEarn: 1, LocationEarn: 2, PlayerEarned: 3, ResourceDestroyed: 4 } as const;
export type SysTriggerType = (typeof SysTriggerType)[keyof typeof SysTriggerType];

export const UiElementType = { PlayerInventoryItem: 1, LocationInventoryItem: 2, PlayerInventoryItemLabeled: 10, LocationInventoryItemLabeled: 11, PlayerInventory: 3, LocationInventory: 4, Shop: 5, Travel: 6, Journal: 7, Characters: 8, PlayerIcon: 9, NextTurn: 12, Menu: 13, PlayerCrafting: 22, Market: 23, Build: 24, JournalTabQuests: 30, JournalTabResearch: 31, JournalTabAchievements: 32, JournalTabCollection: 33, JournalTabStory: 34, PlayerTabInventory: 40, PlayerTabCrafting: 41, PlayerTabSkills: 42, PlayerTabStats: 43, ShopTabBuy: 50, ShopTabSell: 51 } as const;
export type UiElementType = (typeof UiElementType)[keyof typeof UiElementType];

export const UiLocationType = { TopLeft: 1, TopCenter: 2, TopRight: 3, MiddleLeft: 4, MiddleRight: 5, BottomLeft: 6, BottomCenter: 7, BottomRight: 8 } as const;
export type UiLocationType = (typeof UiLocationType)[keyof typeof UiLocationType];
