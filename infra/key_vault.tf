data "azurerm_client_config" "current" {}

resource "azurerm_key_vault" "moviematch" {
  name                       = "kv-moviematch-dev-c9ca"
  resource_group_name        = azurerm_resource_group.moviematch.name
  location                   = var.app_location
  tenant_id                  = data.azurerm_client_config.current.tenant_id
  sku_name                   = "standard"
  rbac_authorization_enabled = true
}
