resource "azurerm_resource_group" "moviematch" {
  name     = var.resource_group_name #rg-moviematch-dev
  location = var.resource_group_location

  tags = {
    project     = "MovieMatch"
    environment = "dev"
  }
}
