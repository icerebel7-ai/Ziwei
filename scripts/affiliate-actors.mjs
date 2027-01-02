const primaryActors={financeA:0,financeB:1,consumer:2,partner:3,operations:4}
export const consumerActor=primaryActors.consumer
export const secondConsumerBrowser=Object.keys(primaryActors).length
export const browserActors=Object.freeze([...Object.values(primaryActors),consumerActor])
